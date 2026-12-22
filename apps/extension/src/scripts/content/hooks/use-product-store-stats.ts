import { useQuery } from "@tanstack/react-query";
import { browser } from "webextension-polyfill-ts";
import type {
	GetProductStoreStatsMessage,
	ProductStoreStats,
} from "@/scripts/types/product-messages";

export const useProductStoreStats = () =>
	useQuery({
		queryKey: ["productStoreStats"],
		queryFn: getProductStoreStats,
		staleTime: 0,
		refetchInterval: 2000,
		retry: 1,
	});

export const getProductStoreStats = async (): Promise<ProductStoreStats> => {
	const message: GetProductStoreStatsMessage = { type: "getProductStoreStats" };
	return (await browser.runtime.sendMessage(message)) as ProductStoreStats;
};
