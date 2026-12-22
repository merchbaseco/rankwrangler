import { formatBsr } from "@rankwrangler/history-chart/bsr-format";
import {
	classifyBsr,
	tierClassName,
} from "@rankwrangler/history-chart/bsr-tier";
import type { HistoryRange } from "@rankwrangler/history-chart/rank-history-axis";
import { useState } from "react";
import type { ProductIdentifier } from "@/scripts/types/product";
import { useProductHistory } from "../hooks/use-product-history";
import { useRankChartOptions } from "../hooks/use-rank-chart-options";
import { HistoryRangeSegment } from "./history-range-segment";
import { ProductHistoryChart } from "./product-history-chart";
import { RankChartOptionsMenu } from "./rank-chart-options-menu";

const CHART_HEIGHT = 320;
const COMPACT_CHART_HEIGHT = 168;

export const ProductHistorySection = ({
	compact = false,
	enabled,
	productIdentifier,
}: {
	compact?: boolean;
	enabled: boolean;
	productIdentifier: ProductIdentifier;
}) => {
	const [range, setRange] = useState<HistoryRange>("all");
	const chart = useRankChartOptions();
	const history = useProductHistory({ enabled, productIdentifier, range });
	const height = compact ? COMPACT_CHART_HEIGHT : CHART_HEIGHT;
	const body = (
		<ProductHistoryChart
			compact={compact}
			error={history.error}
			height={height}
			isLoading={history.isLoading}
			onRetry={() => history.refetch()}
			price={chart.options.price ? history.price : null}
			scale={chart.options.scale}
			series={history.series}
		/>
	);

	if (compact) {
		return (
			<div className="mt-1 w-full border-gray-200 border-t pt-1.5 [--rank-chart-surface:#ffffff]">
				<div className="flex items-center gap-2 pb-1">
					<span className="flex-1 text-gray-600 text-xs">Rank history</span>
					<HistoryRangeSegment onChange={setRange} value={range} />
				</div>
				<div className="flex items-center justify-center" style={{ height }}>
					{body}
				</div>
			</div>
		);
	}

	return (
		<section
			aria-label="Rank history"
			className="w-full bg-rw-surface font-rw-sans text-rw-ink"
		>
			<div className="flex h-11 items-center gap-2.5 px-3">
				<h2 className="m-0 whitespace-nowrap font-semibold text-[14px]">
					Rank history
				</h2>
				<span className="flex min-w-0 items-center gap-2.5 whitespace-nowrap text-[13px] text-rw-muted">
					{history.latest ? <LatestRank rank={history.latest} /> : null}
					{history.category ? (
						<span className="truncate">{history.category}</span>
					) : null}
				</span>
				<span aria-hidden className="flex-1" />
				<HistoryRangeSegment onChange={setRange} value={range} />
				<RankChartOptionsMenu
					onChange={chart.setOptions}
					options={chart.options}
				/>
			</div>
			<div
				className="box-content flex items-center justify-center px-3 pb-2.5"
				style={{ height }}
			>
				{body}
			</div>
		</section>
	);
};

const LatestRank = ({ rank }: { rank: number }) => (
	<span
		className={`inline-flex items-center gap-1.5 ${tierClassName(classifyBsr(rank))}`}
	>
		<span className="h-3 w-1 rounded-[1px] bg-tier-sw" />
		<span className="font-rw-mono font-semibold text-tier-fg tabular-nums">
			{formatBsr(rank)}
		</span>
	</span>
);
