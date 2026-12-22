import {
	isRankScale,
	type RankScale,
} from "@rankwrangler/history-chart/rank-history-axis";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { browser } from "webextension-polyfill-ts";
import { log } from "@/utils/logger";

export interface RankChartOptions {
	readonly scale: RankScale;
	readonly price: boolean;
}

const storageKey = "rankChartOptions";
const queryKey = ["rankChartOptions"] as const;
const defaults: RankChartOptions = { price: true, scale: "tiers" };

export const useRankChartOptions = () => {
	const queryClient = useQueryClient();
	const { data } = useQuery({
		queryKey,
		queryFn: readOptions,
		staleTime: Number.POSITIVE_INFINITY,
	});
	const setOptions = (next: RankChartOptions) => {
		queryClient.setQueryData(queryKey, next);
		browser.storage.local.set({ [storageKey]: next }).catch((error) => {
			log.warn("Could not save the rank chart options", { error });
		});
	};
	return { options: data ?? defaults, setOptions };
};

const readOptions = async (): Promise<RankChartOptions> => {
	const stored: unknown = (await browser.storage.local.get(storageKey))[
		storageKey
	];
	if (typeof stored !== "object" || stored === null) {
		return defaults;
	}
	const { price, scale } = stored as Record<string, unknown>;
	return {
		price: typeof price === "boolean" ? price : defaults.price,
		scale: isRankScale(scale) ? scale : defaults.scale,
	};
};
