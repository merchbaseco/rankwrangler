import type { ProductStoreStats } from "../../types/product-messages";
import { countStoredProducts, listStoredProducts } from "../product-store";
import { products } from "../products";

export const handleGetProductStoreStats =
	async (): Promise<ProductStoreStats> => {
		const [cacheSize, entries] = await Promise.all([
			countStoredProducts(),
			listStoredProducts(50),
		]);
		return { cacheSize, inFlight: products.inFlightCount(), entries };
	};
