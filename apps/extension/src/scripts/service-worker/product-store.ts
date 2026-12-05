import { db, type StoredProduct } from "../db/index";
import type { Product, ProductIdentifier } from "../types/product";
import {
	type ProductStoreDebugEntry,
	productKey,
} from "../types/product-messages";

/** Served straight from the cache. */
export const FRESH_MS = 6 * 60 * 60 * 1000;
/** Served from the cache while one background request refreshes it. */
export const SERVE_STALE_MS = 48 * 60 * 60 * 1000;
const RETAIN_MS = 14 * 24 * 60 * 60 * 1000;

export const readStoredProducts = async (
	identities: readonly ProductIdentifier[]
): Promise<Map<string, StoredProduct>> => {
	const rows = await db.products.bulkGet(
		identities.map(({ asin, marketplaceId }) => [asin, marketplaceId])
	);
	const stored = new Map<string, StoredProduct>();
	for (const row of rows) {
		if (row) {
			stored.set(productKey(row), row);
		}
	}
	return stored;
};

export const writeStoredProducts = async (
	products: readonly Product[],
	fetchedAt: number
): Promise<void> => {
	await db.products.bulkPut(
		products.map((product) => ({
			asin: product.asin,
			marketplaceId: product.marketplaceId,
			product,
			fetchedAt,
		}))
	);
};

export const pruneStoredProducts = async (now = Date.now()): Promise<void> => {
	await db.products
		.where("fetchedAt")
		.below(now - RETAIN_MS)
		.delete();
};

export const clearStoredProducts = (): Promise<void> => db.products.clear();

export const countStoredProducts = (): Promise<number> => db.products.count();

export const listStoredProducts = async (
	limit: number
): Promise<ProductStoreDebugEntry[]> => {
	const rows = await db.products
		.orderBy("fetchedAt")
		.reverse()
		.limit(limit)
		.toArray();
	return rows.map((row) => ({
		asin: row.asin,
		marketplaceId: row.marketplaceId,
		fetchedAt: new Date(row.fetchedAt).toISOString(),
		salesRank: row.product.rootCategoryBsr ?? null,
		categoryName: row.product.rootCategoryDisplayName ?? null,
	}));
};
