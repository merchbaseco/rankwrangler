import {
	createRankWranglerClient,
	DEFAULT_API_BASE_URL,
} from "@rankwrangler/http-client";
import { log } from "../../utils/logger";
import type { Product, ProductIdentifier } from "../types/product";
import {
	type ProductFailureReason,
	type ProductResult,
	productKey,
} from "../types/product-messages";
import { getExtensionToken } from "./extension-auth";
import { writeStoredProducts } from "./product-store";

const GET_MANY_LIMIT = 200;
const QUOTA_COOLDOWN_MS = 10 * 60 * 1000;
let quotaBlockedUntil = 0;

/**
 * One `product.getMany` per 200 Products. getMany serves stored listing data and the last-known
 * rank without waiting on a Keepa history refresh, which is all a rank badge shows.
 */
export const fetchProductBatch = async (
	identities: readonly ProductIdentifier[]
): Promise<Record<string, ProductResult>> => {
	if (Date.now() < quotaBlockedUntil) {
		return failAll(identities, "quota");
	}
	const token = await getExtensionToken().catch(() => null);
	if (!token) {
		return failAll(identities, "signed-out");
	}
	const client = createRankWranglerClient({
		baseUrl: DEFAULT_API_BASE_URL,
		headers: { Authorization: `Bearer ${token}` },
	});

	const results: Record<string, ProductResult> = {};
	for (let start = 0; start < identities.length; start += GET_MANY_LIMIT) {
		const chunk = identities.slice(start, start + GET_MANY_LIMIT);
		try {
			const response = await client.product.getMany.mutate({
				products: chunk.map(({ asin, marketplaceId }) => ({
					asin,
					marketplaceId,
				})),
			});
			const fetchedAt = Date.now();
			const products = response.map((item) => toProduct(item, fetchedAt));
			await writeStoredProducts(products, fetchedAt).catch((error: unknown) =>
				log.warn("Failed to cache Products", { error })
			);
			for (const product of products) {
				results[productKey(product)] = { ok: true, product };
			}
		} catch (error) {
			const reason = failureReason(resolveTrpcErrorCode(error));
			log.error("Product batch fetch failed", { size: chunk.length, reason });
			if (reason === "quota") {
				quotaBlockedUntil = Date.now() + QUOTA_COOLDOWN_MS;
			}
			Object.assign(results, failAll(chunk, reason));
		}
	}
	return results;
};

type BasicProduct = Awaited<
	ReturnType<
		ReturnType<typeof createRankWranglerClient>["product"]["getMany"]["mutate"]
	>
>[number];

const toProduct = (item: BasicProduct, fetchedAt: number): Product => ({
	asin: item.asin,
	marketplaceId: item.marketplaceId,
	amazonListingStatus: item.amazonListingStatus,
	...(item.firstAvailableAt ? { creationDate: item.firstAvailableAt } : {}),
	rootCategoryBsr: item.salesRank,
	rootCategoryDisplayName: item.category?.name ?? null,
	metadata: {
		success: true,
		thumbnailStatus: item.imageUrl ? "available" : "unavailable",
	},
	freshness: { stale: false, updatedAt: new Date(fetchedAt).toISOString() },
});

const failureReason = (code: string | null): ProductFailureReason => {
	switch (code) {
		case "UNAUTHORIZED":
		case "FORBIDDEN":
			return "unauthorized";
		case "TOO_MANY_REQUESTS":
			return "quota";
		case null:
			return "offline";
		default:
			return "unavailable";
	}
};

const failureMessages: Record<ProductFailureReason, string> = {
	"signed-out": "Sign in from the RankWrangler popup.",
	unauthorized: "Your Merchbase account can't use RankWrangler.",
	quota: "Daily RankWrangler limit reached.",
	unavailable: "RankWrangler is temporarily unavailable.",
	offline: "Can't reach RankWrangler.",
};

const failAll = (
	identities: readonly ProductIdentifier[],
	reason: ProductFailureReason
): Record<string, ProductResult> =>
	Object.fromEntries(
		identities.map((identity) => [
			productKey(identity),
			{
				ok: false,
				reason,
				retryable: reason === "unavailable" || reason === "offline",
				message: failureMessages[reason],
			} satisfies ProductResult,
		])
	);

const resolveTrpcErrorCode = (error: unknown): string | null => {
	if (error && typeof error === "object" && "data" in error) {
		const code = (error as { data?: { code?: unknown } }).data?.code;
		return typeof code === "string" ? code : null;
	}
	return null;
};
