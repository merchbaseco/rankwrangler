import type { StoredProduct } from "../db/index";
import type { Product, ProductIdentifier } from "../types/product";
import {
	isProductFailure,
	type ProductResult,
	productKey,
} from "../types/product-messages";

export interface ProductResolverDeps {
	read: (
		identities: readonly ProductIdentifier[]
	) => Promise<Map<string, StoredProduct>>;
	/** Fetches one batch from RankWrangler and stores what succeeds. */
	fetchBatch: (
		identities: readonly ProductIdentifier[]
	) => Promise<Record<string, ProductResult>>;
	freshMs: number;
	serveStaleMs: number;
	now?: () => number;
	onBackgroundError?: (error: unknown) => void;
}

/**
 * Resolves Products cache-first. Fresh entries cost nothing; aging entries are served at once
 * while one background request refreshes them; anything older or missing is fetched. A Product
 * already being fetched joins that request instead of starting another, across every tab.
 */
export const createProductResolver = (deps: ProductResolverDeps) => {
	const now = deps.now ?? Date.now;
	const inFlight = new Map<string, Promise<ProductResult>>();

	const fetchDeduped = (identities: readonly ProductIdentifier[]) => {
		const missing = identities.filter((id) => !inFlight.has(productKey(id)));
		if (missing.length > 0) {
			const batch = deps.fetchBatch(missing);
			for (const identity of missing) {
				const key = productKey(identity);
				const pending = batch
					.then((results) => results[key] ?? unavailable())
					.catch(() => unavailable())
					.finally(() => {
						if (inFlight.get(key) === pending) {
							inFlight.delete(key);
						}
					});
				inFlight.set(key, pending);
			}
		}
		return identities.map(
			(identity) =>
				[productKey(identity), inFlight.get(productKey(identity))] as const
		);
	};

	const resolve = async (
		identities: readonly ProductIdentifier[],
		{ force = false }: { force?: boolean } = {}
	): Promise<Record<string, ProductResult>> => {
		const unique = uniqueIdentities(identities);
		const stored = force
			? new Map<string, StoredProduct>()
			: await deps.read(unique);
		const at = now();
		const { results, toFetch, toRevalidate } = partitionByAge(
			unique,
			stored,
			at,
			deps
		);

		if (toRevalidate.length > 0) {
			Promise.all(
				fetchDeduped(toRevalidate).map(([, pending]) => pending)
			).catch((error: unknown) => deps.onBackgroundError?.(error));
		}

		const fetched = await Promise.all(
			fetchDeduped(toFetch).map(
				async ([key, pending]) => [key, await pending] as const
			)
		);
		for (const [key, result] of fetched) {
			const entry = stored.get(key);
			// A failed refresh of an old entry still beats an error badge.
			results[key] =
				(!result || isProductFailure(result)) && entry
					? { ok: true, product: freshProduct(entry, at, deps.freshMs) }
					: (result ?? unavailable());
		}
		return results;
	};

	return { resolve, inFlightCount: () => inFlight.size };
};

const partitionByAge = (
	identities: readonly ProductIdentifier[],
	stored: Map<string, StoredProduct>,
	at: number,
	{
		freshMs,
		serveStaleMs,
	}: Pick<ProductResolverDeps, "freshMs" | "serveStaleMs">
) => {
	const results: Record<string, ProductResult> = {};
	const toFetch: ProductIdentifier[] = [];
	const toRevalidate: ProductIdentifier[] = [];
	for (const identity of identities) {
		const key = productKey(identity);
		const entry = stored.get(key);
		const age = entry ? at - entry.fetchedAt : Number.POSITIVE_INFINITY;
		if (entry && age < serveStaleMs) {
			results[key] = { ok: true, product: freshProduct(entry, at, freshMs) };
			if (age >= freshMs) {
				toRevalidate.push(identity);
			}
		} else {
			toFetch.push(identity);
		}
	}
	return { results, toFetch, toRevalidate };
};

const freshProduct = (
	entry: StoredProduct,
	at: number,
	freshMs: number
): Product => ({
	...entry.product,
	freshness: {
		stale: at - entry.fetchedAt >= freshMs,
		updatedAt: new Date(entry.fetchedAt).toISOString(),
	},
});

const uniqueIdentities = (identities: readonly ProductIdentifier[]) => [
	...new Map(identities.map((id) => [productKey(id), id])).values(),
];

const unavailable = (): ProductResult => ({
	ok: false,
	reason: "unavailable",
	retryable: true,
	message: "RankWrangler is temporarily unavailable.",
});
