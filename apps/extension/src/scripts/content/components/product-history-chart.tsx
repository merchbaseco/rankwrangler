import type { RankChartPrice } from "@rankwrangler/history-chart/rank-chart-price";
import type { RankScale } from "@rankwrangler/history-chart/rank-history-axis";
import {
	type RankChartTooltip,
	RankHistoryChart,
} from "@rankwrangler/history-chart/rank-history-chart";
import type { RankPoint } from "@rankwrangler/history-chart/sparkline-geometry";
import { LineChart, TriangleAlert } from "lucide-react";
import type { ReactNode } from "react";

/** How far the tip keeps from the hovered sample, and from the drawing's top and bottom. */
const TIP_GAP = 12;
const TIP_EDGE = 30;

/**
 * The rank chart in the state its history is in: a quiet block while it
 * loads, the error with a retry, an empty note when the window holds too
 * little to draw, else the shared rank chart with a gray wash under the line (Amazon's
 * pages read the website's dot grid as noise) and a tip that follows
 * the hovered sample. Every state keeps the frame's height, so nothing moves.
 */
export const ProductHistoryChart = ({
	compact,
	error,
	height,
	isLoading,
	onRetry,
	price,
	scale,
	series,
}: {
	compact: boolean;
	error: string | null;
	height: number;
	isLoading: boolean;
	onRetry: () => void;
	price: RankChartPrice | null;
	scale: RankScale;
	series: readonly RankPoint[];
}) => {
	if (isLoading) {
		return (
			<div className="h-full w-full animate-pulse rounded-[5px] bg-rw-well" />
		);
	}
	if (error) {
		return (
			<ChartNote
				action={
					<button
						className="mt-2 h-7 cursor-default rounded-[7px] bg-rw-control px-3 font-medium text-[12px] text-rw-ink hover:bg-rw-border"
						onClick={onRetry}
						type="button"
					>
						Retry
					</button>
				}
				compact={compact}
				description={error}
				icon={<TriangleAlert className="size-4 text-rw-danger" />}
				title="Couldn't load rank history"
			/>
		);
	}
	if (series.length < 2) {
		return (
			<ChartNote
				compact={compact}
				description="Try a longer range, or check back after the next Keepa sync."
				icon={<LineChart className="size-4" />}
				title="No rank history in this range"
			/>
		);
	}
	return (
		<RankHistoryChart
			compact={compact}
			fill="wash"
			height={height}
			price={price}
			scale={scale}
			series={series}
			tooltip={floatingTooltip(height)}
		/>
	);
};

const ChartNote = ({
	action,
	compact,
	description,
	icon,
	title,
}: {
	action?: ReactNode;
	compact: boolean;
	description: string;
	icon: ReactNode;
	title: string;
}) => (
	<div className="flex max-w-80 flex-col items-center text-center">
		{compact ? null : (
			<span className="mb-2.5 flex size-8 items-center justify-center rounded-[7px] bg-rw-well text-rw-muted">
				{icon}
			</span>
		)}
		<span className="font-semibold text-[13px] text-rw-ink">{title}</span>
		<span className="mt-0.5 text-[12px] text-rw-muted leading-snug">
			{description}
		</span>
		{action}
	</div>
);

/**
 * A tip beside the hovered sample, inside the drawing's own box: right of the
 * sample in the left half, left of it in the right half, kept off the edges.
 */
const floatingTooltip =
	(height: number): RankChartTooltip =>
	({ anchor, children, content, width }) => (
		<div className="relative">
			{children}
			{anchor && content ? (
				<div
					className="pointer-events-none absolute z-10 whitespace-nowrap rounded-[7px] bg-rw-raised px-2.5 py-1.5 text-[12px] text-rw-ink leading-[1.4] shadow-rw-overlay"
					style={{
						left: anchor.x,
						top: Math.min(Math.max(anchor.y, TIP_EDGE), height - TIP_EDGE),
						transform:
							anchor.x > width / 2
								? `translate(calc(-100% - ${TIP_GAP}px), -50%)`
								: `translate(${TIP_GAP}px, -50%)`,
					}}
				>
					{content}
				</div>
			) : null}
		</div>
	);
