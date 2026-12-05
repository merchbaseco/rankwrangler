import { z } from "zod";
import { log } from "../../utils/logger";
import type { Product, ProductIdentifier } from "../types/product";
import {
	type ProductFailureReason,
	type ProductResult,
	productKey,
} from "../types/product-messages";
import { McpToolError } from "./mcp-client";
import { writeStoredProducts } from "./product-store";
import { rankWranglerMcp } from "./rankwrangler-mcp";

const GET_MANY_LIMIT = 200;
const QUOTA_COOLDOWN_MS = 10 * 60 * 1000;
let quotaBlockedUntil = 0;

/**
 * One MCP `getMany` per marketplace and 200 Products. getMany serves stored listing data and the
 * last-known rank without waiting on a Keepa history refresh, which is all a rank badge shows.
 */
export const fetchProductBatch = async (
	identities: readonly ProductIdentifier[]
): Promise<Record<string, ProductResult>> => {
	if (Date.now() < quotaBlockedUntil) {
		return failAll(identities, "quota");
	}
	const results: Record<string, ProductResult> = {};
	for (const chunk of chunksByMarketplace(identities)) {
		try {
			const response = basicProductsSchema.parse(
				await rankWranglerMcp.callTool("rankwrangler_product", {
					operation: "getMany",
					marketplaceId: chunk[0]?.marketplaceId,
					asins: chunk.map(({ asin }) => asin),
				})
			);
			const fetchedAt = Date.now();
			const products = response
				.filter(isResolved)
				.map((item) => toProduct(item, fetchedAt));
			Object.assign(
				results,
				failAll(
					response.filter((item) => !isResolved(item)),
					"pending"
				)
			);
			await writeStoredProducts(products, fetchedAt).catch((error: unknown) =>
				log.warn("Failed to cache Products", { error })
			);
			for (const product of products) {
				results[productKey(product)] = { ok: true, product };
			}
		} catch (error) {
			const reason = failureReason(error);
			log.error("Product batch fetch failed", { size: chunk.length, reason });
			if (reason === "quota") {
				quotaBlockedUntil = Date.now() + quotaCooldownMs(error);
			}
			Object.assign(results, failAll(chunk, reason));
		}
	}
	return results;
};

const basicProductsSchema = z.array(
	z.object({
		asin: z.string(),
		marketplaceId: z.string(),
		amazonListingStatus: z.enum(["active", "deleted", "pending"]),
		imageUrl: z.string().nullable(),
		firstAvailableAt: z.string().nullable(),
		category: z.object({ name: z.string().nullable() }).nullable(),
		salesRank: z.number().nullable(),
	})
);

type BasicProduct = z.infer<typeof basicProductsSchema>[number];
type ResolvedProduct = BasicProduct & {
	amazonListingStatus: "active" | "deleted";
};

const isResolved = (item: BasicProduct): item is ResolvedProduct =>
	item.amazonListingStatus !== "pending";

const toProduct = (item: ResolvedProduct, fetchedAt: number): Product => ({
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

const chunksByMarketplace = (identities: readonly ProductIdentifier[]) => {
	const byMarketplace = new Map<string, ProductIdentifier[]>();
	for (const identity of identities) {
		const group = byMarketplace.get(identity.marketplaceId) ?? [];
		group.push(identity);
		byMarketplace.set(identity.marketplaceId, group);
	}
	return [...byMarketplace.values()].flatMap((group) =>
		Array.from({ length: Math.ceil(group.length / GET_MANY_LIMIT) }, (_, i) =>
			group.slice(i * GET_MANY_LIMIT, (i + 1) * GET_MANY_LIMIT)
		)
	);
};

const failureReason = (error: unknown): ProductFailureReason => {
	if (!(error instanceof McpToolError)) {
		return "unavailable";
	}
	switch (error.code) {
		case "SIGNED_OUT":
			return "signed-out";
		case "UNAUTHORIZED":
		case "FORBIDDEN":
			return "unauthorized";
		case "RATE_LIMITED":
			return "quota";
		case "OFFLINE":
			return "offline";
		default:
			return "unavailable";
	}
};

/** At least ten minutes, longer when the server says when the allowance resets. */
const quotaCooldownMs = (error: unknown) =>
	Math.max(
		QUOTA_COOLDOWN_MS,
		error instanceof McpToolError ? (error.retryAfterSeconds ?? 0) * 1000 : 0
	);

const failureMessages: Record<ProductFailureReason, string> = {
	"signed-out": "Sign in from the RankWrangler popup.",
	unauthorized: "Your Merchbase account can't use RankWrangler.",
	quota: "Daily RankWrangler limit reached.",
	unavailable: "RankWrangler is temporarily unavailable.",
	offline: "Can't reach RankWrangler.",
	pending: "RankWrangler is looking this Product up.",
};

const RETRYABLE_REASONS = new Set<ProductFailureReason>([
	"unavailable",
	"offline",
	"pending",
]);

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
				retryable: RETRYABLE_REASONS.has(reason),
				message: failureMessages[reason],
			} satisfies ProductResult,
		])
	);
