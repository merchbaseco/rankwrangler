import type { Product, ProductIdentifier } from "./product";

export interface FetchProductsMessage {
	type: "fetchProducts";
	products: ProductIdentifier[];
	/** Skip the cache, for an explicit refresh from the detail-page badge. */
	force?: boolean;
}

export type ProductFailureReason =
	| "signed-out"
	| "unauthorized"
	| "quota"
	| "unavailable"
	| "offline"
	/** RankWrangler had never seen this Product and is looking it up; ask again shortly. */
	| "pending";

export interface ProductFailure {
	ok: false;
	reason: ProductFailureReason;
	retryable: boolean;
	message: string;
}

export type ProductResult = { ok: true; product: Product } | ProductFailure;

/** The extension compiles without strict mode, which keeps `ok` from narrowing the union. */
export const isProductFailure = (
	result: ProductResult
): result is ProductFailure => result.ok === false;

export interface FetchProductsResponse {
	results: Record<string, ProductResult>;
}

export interface GetProductStoreStatsMessage {
	type: "getProductStoreStats";
}

export interface ProductStoreDebugEntry {
	asin: string;
	marketplaceId: string;
	fetchedAt: string;
	salesRank: number | null;
	categoryName: string | null;
}

export interface ProductStoreStats {
	cacheSize: number;
	inFlight: number;
	entries: ProductStoreDebugEntry[];
}

export const productKey = ({ asin, marketplaceId }: ProductIdentifier) =>
	`${marketplaceId}:${asin}`;
