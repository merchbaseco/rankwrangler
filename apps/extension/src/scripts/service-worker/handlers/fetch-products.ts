import type {
	FetchProductsMessage,
	FetchProductsResponse,
} from "../../types/product-messages";
import { products } from "../products";

export const handleFetchProducts = async (
	message: FetchProductsMessage
): Promise<FetchProductsResponse> => ({
	results: await products.resolve(message.products, { force: message.force }),
});
