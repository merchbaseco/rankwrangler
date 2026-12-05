import { priceSteps } from "@rankwrangler/history-chart/price-steps";
import type { RankChartPrice } from "@rankwrangler/history-chart/rank-chart-price";
import {
	type HistoryRange,
	historyRangeDays,
} from "@rankwrangler/history-chart/rank-history-axis";
import type { RankPoint } from "@rankwrangler/history-chart/sparkline-geometry";
import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { browser } from "webextension-polyfill-ts";
import type { ProductIdentifier } from "@/scripts/types/product";
import type {
	ProductHistory,
	ProductHistoryResponse,
} from "@/scripts/types/product-history";

/** A Product's history is read once per open and reused while it stays this fresh. */
const HISTORY_STALE_MS = 10 * 60 * 1000;
const DAY_MS = 86_400_000;

/**
 * The rank chart's data for one Product: its whole daily history, fetched once
 * when the chart first shows and cached, then windowed to `range` on the
 * client so changing the range never asks the server again. Price is the new
 * price as steps (the public history has no list price, so it never shows a sale).
 */
export const useProductHistory = ({
	enabled,
	productIdentifier,
	range,
}: {
	enabled: boolean;
	productIdentifier: ProductIdentifier;
	range: HistoryRange;
}) => {
	const query = useQuery({
		queryKey: [
			"productHistory",
			productIdentifier.marketplaceId,
			productIdentifier.asin,
		],
		queryFn: () => fetchProductHistory(productIdentifier),
		enabled,
		gcTime: 30 * 60 * 1000,
		refetchOnWindowFocus: false,
		retry: false,
		staleTime: HISTORY_STALE_MS,
	});

	const history = query.data;
	const series = useMemo(() => windowSeries(history, range), [history, range]);
	const price = useMemo(() => chartPrice(history), [history]);

	return {
		category: history?.categoryName ?? null,
		error: query.error instanceof Error ? query.error.message : null,
		isLoading: query.isPending && enabled,
		latest: latestRank(history),
		price,
		refetch: query.refetch,
		series,
	};
};

const fetchProductHistory = async ({
	asin,
	marketplaceId,
}: ProductIdentifier): Promise<ProductHistory> => {
	const response = (await browser.runtime.sendMessage({
		type: "fetchProductHistory",
		asin,
		marketplaceId,
	})) as ProductHistoryResponse | undefined;
	if (!response) {
		throw new Error("RankWrangler did not answer. Reload the page and retry.");
	}
	// The extension compiles without strict mode, which keeps `success` from narrowing the union.
	if ("error" in response) {
		throw new Error(response.error);
	}
	return response.data;
};

/** The ranked days inside the window, oldest first. */
const windowSeries = (
	history: ProductHistory | undefined,
	range: HistoryRange
): RankPoint[] => {
	const days = historyRangeDays[range];
	const start =
		days === null ? Number.NEGATIVE_INFINITY : Date.now() - days * DAY_MS;
	return (history?.salesRank ?? []).flatMap(([day, rank]) =>
		rank !== null && rank > 0 && Date.parse(day) >= start
			? [{ at: day, salesRank: rank }]
			: []
	);
};

const chartPrice = (
	history: ProductHistory | undefined
): RankChartPrice | null => {
	if (!history?.price) {
		return null;
	}
	const samples = history.price.days.map(([day, cents]) => ({
		at: Date.parse(day),
		cents: cents !== null && cents > 0 ? cents : null,
	}));
	return {
		currencyCode: history.price.currencyCode,
		steps: priceSteps(samples, []),
	};
};

const latestRank = (history: ProductHistory | undefined): number | null => {
	const ranked = (history?.salesRank ?? []).filter(
		([, rank]) => rank !== null && rank > 0
	);
	return ranked.at(-1)?.[1] ?? null;
};
