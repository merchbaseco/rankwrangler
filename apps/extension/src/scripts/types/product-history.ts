/** One daily reading, oldest first: the UTC day it starts and the value at its end, or null. */
export type ProductHistoryDay = readonly [day: string, value: number | null];

/**
 * A Product's stored history for the rank chart: the main-category BSR and the
 * new price a buyer pays, one reading per day across everything stored, so the
 * chart can window it (30d, 90d, 1y, All) without another request.
 */
export interface ProductHistory {
	readonly marketplaceId: string;
	readonly asin: string;
	/** The category the rank is measured in. */
	readonly categoryName: string | null;
	readonly salesRank: readonly ProductHistoryDay[];
	/** New price in minor units; null on a day without an offer. */
	readonly price: {
		readonly currencyCode: string;
		readonly days: readonly ProductHistoryDay[];
	} | null;
}

export type ProductHistoryResponse =
	| { success: true; data: ProductHistory }
	| { success: false; error: string };
