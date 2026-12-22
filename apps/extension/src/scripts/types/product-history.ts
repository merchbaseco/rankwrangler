export type ProductHistoryDay = readonly [day: string, value: number | null];

export interface ProductHistory {
	readonly marketplaceId: string;
	readonly asin: string;
	readonly categoryName: string | null;
	readonly salesRank: readonly ProductHistoryDay[];
	readonly price: {
		readonly currencyCode: string;
		readonly days: readonly ProductHistoryDay[];
	} | null;
}

export type ProductHistoryResponse =
	| { success: true; data: ProductHistory }
	| { success: false; error: string };
