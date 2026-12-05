import { expect, test } from "bun:test";
import type { StoredProduct } from "../src/scripts/db/index";
import { createProductResolver } from "../src/scripts/service-worker/product-resolver";
import type { Product, ProductIdentifier } from "../src/scripts/types/product";
import {
	type ProductResult,
	productKey,
} from "../src/scripts/types/product-messages";

const HOUR = 60 * 60 * 1000;
const NOW = 1000 * HOUR;
const marketplaceId = "ATVPDKIKX0DER";
const id = (asin: string): ProductIdentifier => ({ asin, marketplaceId });
const product = (asin: string, rank: number): Product => ({
	asin,
	marketplaceId,
	amazonListingStatus: "active",
	rootCategoryBsr: rank,
	rootCategoryDisplayName: "Clothing",
	metadata: { success: true },
	freshness: { stale: false, updatedAt: null },
});

const fixture = ({
	stored = [] as StoredProduct[],
	fetchResult = (ids: readonly ProductIdentifier[]) =>
		Object.fromEntries(
			ids.map((x) => [
				productKey(x),
				{ ok: true, product: product(x.asin, 9) } as ProductResult,
			])
		),
} = {}) => {
	const batches: string[][] = [];
	let release: () => void = () => undefined;
	const gate = new Promise<void>((resolve) => {
		release = resolve;
	});
	const resolver = createProductResolver({
		read: (ids) =>
			Promise.resolve(
				new Map(
					stored
						.filter((row) => ids.some((x) => productKey(x) === productKey(row)))
						.map((row) => [productKey(row), row])
				)
			),
		fetchBatch: async (ids) => {
			batches.push(ids.map((x) => x.asin));
			await gate;
			return fetchResult(ids);
		},
		freshMs: 6 * HOUR,
		serveStaleMs: 48 * HOUR,
		now: () => NOW,
	});
	return { resolver, batches, release };
};

const row = (asin: string, ageMs: number, rank = 1): StoredProduct => ({
	asin,
	marketplaceId,
	product: product(asin, rank),
	fetchedAt: NOW - ageMs,
});

test("fresh cache entries cost no request", async () => {
	const { resolver, batches } = fixture({ stored: [row("B000000001", HOUR)] });
	const results = await resolver.resolve([id("B000000001")]);
	expect(batches).toEqual([]);
	expect(results[productKey(id("B000000001"))]).toMatchObject({
		ok: true,
		product: { rootCategoryBsr: 1, freshness: { stale: false } },
	});
});

test("aging entries answer at once and refresh once in the background", async () => {
	const { resolver, batches, release } = fixture({
		stored: [row("B000000001", 12 * HOUR)],
	});
	const results = await resolver.resolve([id("B000000001")]);
	expect(results[productKey(id("B000000001"))]).toMatchObject({
		ok: true,
		product: { rootCategoryBsr: 1, freshness: { stale: true } },
	});
	expect(batches).toEqual([["B000000001"]]);
	release();
});

test("missing and expired Products share one batch and duplicates collapse", async () => {
	const { resolver, batches, release } = fixture({
		stored: [row("B000000002", 72 * HOUR)],
	});
	const first = resolver.resolve([
		id("B000000001"),
		id("B000000002"),
		id("B000000001"),
	]);
	const second = resolver.resolve([id("B000000002")]);
	release();
	const [a, b] = await Promise.all([first, second]);
	expect(batches).toEqual([["B000000001", "B000000002"]]);
	expect(a[productKey(id("B000000001"))]).toMatchObject({ ok: true });
	expect(b[productKey(id("B000000002"))]).toMatchObject({
		ok: true,
		product: { rootCategoryBsr: 9 },
	});
});

test("a failed fetch falls back to an expired entry before showing an error", async () => {
	const failure: ProductResult = {
		ok: false,
		reason: "offline",
		retryable: true,
		message: "Can't reach RankWrangler.",
	};
	const { resolver, release } = fixture({
		stored: [row("B000000002", 72 * HOUR, 4)],
		fetchResult: (ids) =>
			Object.fromEntries(ids.map((x) => [productKey(x), failure])),
	});
	release();
	const results = await resolver.resolve([id("B000000001"), id("B000000002")]);
	expect(results[productKey(id("B000000001"))]).toEqual(failure);
	expect(results[productKey(id("B000000002"))]).toMatchObject({
		ok: true,
		product: { rootCategoryBsr: 4, freshness: { stale: true } },
	});
});

test("force skips the cache", async () => {
	const { resolver, batches, release } = fixture({
		stored: [row("B000000001", HOUR)],
	});
	release();
	await resolver.resolve([id("B000000001")], { force: true });
	expect(batches).toEqual([["B000000001"]]);
});
