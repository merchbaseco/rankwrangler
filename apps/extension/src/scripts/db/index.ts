import Dexie, { type Table } from "dexie";
import type { Product } from "../types/product";
import type { ProductHistory } from "../types/product-history";

export interface StoredProduct {
	asin: string;
	marketplaceId: string;
	product: Product;
	fetchedAt: number;
}

export interface StoredHistory {
	asin: string;
	marketplaceId: string;
	history: ProductHistory;
	fetchedAt: number;
}

class RankWranglerDB extends Dexie {
	products!: Table<StoredProduct, [string, string]>;
	histories!: Table<StoredHistory, [string, string]>;

	constructor() {
		super("RankWranglerDB");
		this.version(1).stores({
			productRequests: "[asin+marketplaceId]",
			cachedProducts: "[asin+marketplaceId], expiresAt",
		});
		this.version(2).stores({
			productRequests: null,
			cachedProducts: null,
			products: "[asin+marketplaceId], fetchedAt",
		});
		this.version(3).stores({
			histories: "[asin+marketplaceId], fetchedAt",
		});
	}
}

export const db = new RankWranglerDB();
