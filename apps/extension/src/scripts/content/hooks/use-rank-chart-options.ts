import {
	isRankScale,
	type RankScale,
} from "@rankwrangler/history-chart/rank-history-axis";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { browser } from "webextension-polyfill-ts";
import { log } from "@/utils/logger";

/** What the rank chart draws: its axis scale and whether price shows on its own axis. */
export interface RankChartOptions {
	readonly scale: RankScale;
	readonly price: boolean;
}

const storageKey = "rankChartOptions";
const queryKey = ["rankChartOptions"] as const;
const defaults: RankChartOptions = { price: true, scale: "tiers" };

/**
 * The rank chart's options, one preference in extension storage: they hold
 * from one Product to the next, across tabs and visits (the website's chart
 * keeps the same pair, and the same defaults, in its own storage).
 */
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
