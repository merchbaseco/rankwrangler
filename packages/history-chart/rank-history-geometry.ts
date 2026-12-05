import type { BsrTier } from './bsr-tier';
import type { RankPoint } from './sparkline-geometry';
import {
    formatTimeTick,
    MIN_BAND_LABEL_PX,
    type RankScale,
    rankAxis,
    tierBands,
    timeTicks,
} from './rank-history-axis';

export interface RankChartGeometry {
    /** The exact series, oldest first, as an open path. */
    readonly line: string;
    /** The line closed down to the plot's floor, filled with each band's halftone. */
    readonly area: string;
    /** Each tier's rank span on the plot, best (lowest) first; `label` when it is tall enough. */
    readonly bands: readonly {
        readonly tier: BsrTier;
        readonly y: number;
        readonly height: number;
        readonly label: boolean;
    }[];
    /** Dashed rules at the thresholds between bands. */
    readonly cuts: string;
    /** Hairlines at the rank ticks. */
    readonly grid: string;
    readonly yTicks: readonly { readonly y: number; readonly label: string }[];
    readonly xTicks: readonly { readonly x: number; readonly label: string }[];
    readonly plot: {
        readonly left: number;
        readonly right: number;
        readonly top: number;
        readonly bottom: number;
    };
    /** Each sample's position, for the pointer and the markers. */
    readonly points: readonly { readonly x: number; readonly y: number }[];
    /** The best-ranked sample. */
    readonly best: number;
    /** The time the plot spans, oldest to latest sample, in ms; equal for one sample. */
    readonly span: { readonly start: number; readonly end: number };
}

export interface RankChartInset {
    readonly bottom: number;
    readonly left: number;
    readonly right: number;
    readonly top: number;
}

/** Room for the rank labels (left), the tier rail and names (right) and the dates (below). */
export const RANK_CHART_INSET: RankChartInset = { bottom: 26, left: 44, right: 68, top: 10 };

const YEAR_SPAN_MS = 400 * 86_400_000;

/**
 * Lays a rank history into a `width × height` drawing: rank rising from the
 * floor (a worse rank climbs) on the fixed tier axis or a log axis fit to it,
 * over the tier bands of that domain, time across. Returns null without a
 * ranked sample; one sample draws flat across.
 */
export const rankChartGeometry = (
    series: readonly RankPoint[],
    {
        height,
        inset = RANK_CHART_INSET,
        maxTimeTicks,
        rightAxis = 0,
        scale,
        width,
    }: {
        height: number;
        /** Room around the plot; a narrow chart that drops the tier names passes a tighter one. */
        inset?: RankChartInset;
        /** The most date labels the axis may carry; a narrow chart passes fewer. */
        maxTimeTicks?: number;
        /** Room held right of the plot, before the tier rail, for a second y axis. */
        rightAxis?: number;
        scale: RankScale;
        width: number;
    }
): RankChartGeometry | null => {
    const samples = series
        .filter(point => point.salesRank > 0)
        .map(point => ({ rank: point.salesRank, time: Date.parse(point.at) }))
        .filter(point => Number.isFinite(point.time));
    const first = samples[0];
    const last = samples.at(-1);
    if (!(first && last)) {
        return null;
    }
    const axis = rankAxis(
        samples.map(point => point.rank),
        scale
    );
    const plot = {
        bottom: height - inset.bottom,
        left: inset.left,
        right: width - inset.right - rightAxis,
        top: inset.top,
    };
    const plotHeight = plot.bottom - plot.top;
    const y = (rank: number) => plot.bottom - axis.fraction(rank) * plotHeight;
    const span = last.time - first.time;
    const x = (time: number) =>
        span > 0 ? plot.left + ((time - first.time) / span) * (plot.right - plot.left) : plot.left;
    const points =
        samples.length === 1
            ? [
                  { x: plot.left, y: y(first.rank) },
                  { x: plot.right, y: y(first.rank) },
              ]
            : samples.map(point => ({ x: x(point.time), y: y(point.rank) }));
    const line = `M${points.map(point => `${fixed(point.x)} ${fixed(point.y)}`).join(' L')}`;
    const end = points.at(-1) ?? { x: plot.right, y: plot.bottom };
    const bands = tierBands(axis.domain).map(band => ({
        height: y(band.y1) - y(band.y2),
        tier: band.tier,
        y: y(band.y2),
    }));
    return {
        area: `${line} L${fixed(end.x)} ${plot.bottom} L${fixed(points[0]?.x ?? plot.left)} ${plot.bottom} Z`,
        bands: bands.map(band => ({ ...band, label: band.height >= MIN_BAND_LABEL_PX })),
        best: samples.reduce(
            (best, point, index) => (point.rank < (samples[best]?.rank ?? Infinity) ? index : best),
            0
        ),
        cuts: bands
            .slice(0, -1)
            .map(band => `M${plot.left} ${fixed(band.y)} H${plot.right}`)
            .join(' '),
        grid: axis.ticks
            .map(tick => `M${plot.left} ${fixed(y(tick.value))} H${plot.right}`)
            .join(' '),
        line,
        plot,
        points: samples.length === 1 ? points.slice(1) : points,
        span: { end: last.time, start: first.time },
        xTicks: timeTicks(first.time, last.time, maxTimeTicks).map(tick => ({
            label: timeLabel(tick, span),
            x: x(tick),
        })),
        yTicks: axis.ticks.map(tick => ({ label: tick.label, y: y(tick.value) })),
    };
};

/** A month tick names its year in January once the span runs past a year. */
const timeLabel = (tick: number, span: number) =>
    span > YEAR_SPAN_MS && new Date(tick).getUTCMonth() === 0
        ? String(new Date(tick).getUTCFullYear())
        : formatTimeTick(tick, span);

const fixed = (value: number) => value.toFixed(1);
