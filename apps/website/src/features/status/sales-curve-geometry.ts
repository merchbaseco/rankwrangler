import { formatBsrCompact, formatCompact } from '@rankwrangler/history-chart/bsr-format';
import { type BsrTier, bsrTiers, classifyBsr, tierRankRange } from '@rankwrangler/history-chart/bsr-tier';
import { curveMonthlySales, type SalesCurve } from '@/features/bsr/sales-estimate';

export const RANK_DOMAIN = [3_000, 3_000_000] as const;
const SALES_TOP = 10_000;
const SALES_TICKS = [1, 10, 100, 1_000, 10_000] as const;
const RANK_TICKS = [10_000, 30_000, 100_000, 300_000, 1_000_000] as const;
const NARROW_PLOT = 480;
const NARROW_TICKS = [100_000, 300_000, 1_000_000] as const;
const KEY_RANKS = [100_000, 300_000, 1_000_000] as const;
const SAMPLES = 120;
const RAIL = { gap: 6, height: 3 } as const;
const PAD = { bottom: 32, left: 40, right: 12, top: 22 } as const;

export interface CurveEvidence {
    readonly bsr: number;
    readonly typicalSales: number;
}

export const salesCurveGeometry = (
    curve: SalesCurve,
    evidence: readonly CurveEvidence[],
    { height, width }: { height: number; width: number }
) => {
    const plot = {
        bottom: height - PAD.bottom,
        left: PAD.left,
        right: width - PAD.right,
        top: PAD.top,
    };
    const low = Math.log(RANK_DOMAIN[0]);
    const span = Math.log(RANK_DOMAIN[1]) - low;
    const x = (rank: number) =>
        plot.left + ((Math.log(rank) - low) / span) * (plot.right - plot.left);
    const y = (sales: number) => {
        const clamped = Math.min(SALES_TOP, Math.max(1, sales));
        const share = (Math.log(SALES_TOP) - Math.log(clamped)) / Math.log(SALES_TOP);
        return plot.top + share * (plot.bottom - plot.top);
    };
    const median = (rank: number) => curveMonthlySales(curve, rank);
    const samples = Array.from({ length: SAMPLES + 1 }, (_, i) =>
        Math.exp(low + (span * i) / SAMPLES)
    );
    const trace = (ranks: readonly number[]) =>
        `M${ranks.map(rank => `${round(x(rank))},${round(y(median(rank)))}`).join(' L')}`;
    const bands = bsrTiers.flatMap(tier => tierBand(tier, x));
    const rankAt = (px: number) => {
        const clamped = Math.min(plot.right, Math.max(plot.left, px));
        return Math.exp(low + ((clamped - plot.left) / (plot.right - plot.left)) * span);
    };
    const observedTo = Math.max(RANK_DOMAIN[0], ...evidence.map(dot => dot.bsr));
    const observed = [...samples.filter(rank => rank < observedTo), observedTo];
    const projected = [observedTo, ...samples.filter(rank => rank > observedTo)];
    return {
        plot,
        bands,
        rail: { height: RAIL.height, y: plot.bottom + RAIL.gap },
        grid: SALES_TICKS.map(sales => `M${plot.left},${round(y(sales))}H${plot.right}`).join(''),
        area: `${trace(samples)} L${plot.right},${plot.bottom} L${plot.left},${plot.bottom} Z`,
        observedLine: trace(observed),
        projectedLine: trace(projected),
        markers: KEY_RANKS.map(rank => ({
            tier: classifyBsr(rank),
            x: x(rank),
            y: y(median(rank)),
        })),
        evidence: evidence
            .filter(dot => dot.bsr >= RANK_DOMAIN[0] && dot.bsr <= RANK_DOMAIN[1])
            .map(dot => ({ tier: classifyBsr(dot.bsr), x: x(dot.bsr), y: y(dot.typicalSales) })),
        xTicks: (plot.right - plot.left < NARROW_PLOT ? NARROW_TICKS : RANK_TICKS).map(rank => ({
            label: formatBsrCompact(rank),
            x: x(rank),
        })),
        yTicks: SALES_TICKS.map(sales => ({ label: formatCompact(sales), y: y(sales) })),
        rankAt,
        pointAt: (rank: number) => ({ x: x(rank), y: y(median(rank)) }),
    };
};

const tierBand = (tier: BsrTier, x: (rank: number) => number) => {
    const { max, min } = tierRankRange(tier);
    const from = Math.max(min, RANK_DOMAIN[0]);
    const to = Math.min(max ?? Number.POSITIVE_INFINITY, RANK_DOMAIN[1]);
    return to > from ? [{ tier, width: x(to) - x(from), x: x(from) }] : [];
};

const round = (value: number) => Math.round(value * 10) / 10;
