import { daysSince, formatCompact, formatCount } from '@rankwrangler/history-chart/bsr-format';
import { type BsrTier, classifyBsr } from '@rankwrangler/history-chart/bsr-tier';
import type { RankPoint } from '@rankwrangler/history-chart/sparkline-geometry';
import { MISSING_VALUE } from '@/lib/missing-value';
import type { ExploreProduct } from './use-explore-products';

export interface ExploreRow extends ExploreProduct {
    readonly position: number;
    readonly tier: BsrTier;
    readonly delta7d: number | null;
    readonly sold: {
        readonly value: number;
        readonly isEstimate: boolean;
        readonly share: number;
    } | null;
    readonly drops: number | null;
    readonly ageDays: number | null;
}

const WEEK_MS = 7 * 86_400_000;
const WEEK_TOLERANCE_MS = 86_400_000;

export const toExploreRows = (
    products: readonly ExploreProduct[],
    { now = Date.now(), offset = 0 }: { now?: number; offset?: number } = {}
): ExploreRow[] => {
    const sold = products.map(soldPerMonth);
    const most = Math.max(0, ...sold.map(figure => figure?.value ?? 0));
    return products.map((product, index) => {
        const figure = sold[index] ?? null;
        return {
            ...product,
            ageDays: daysSince(product.firstAvailableAt, now),
            delta7d: weekMove(product.bsr30d),
            drops: product.salesRankDrops.last30Days,
            position: offset + index + 1,
            sold: figure ? { ...figure, share: most > 0 ? figure.value / most : 0 } : null,
            tier: classifyBsr(product.salesRank),
        };
    });
};

export const weekMove = (series: readonly RankPoint[]): number | null => {
    const latest = series.at(-1);
    if (!latest || latest.salesRank <= 0) {
        return null;
    }
    const target = Date.parse(latest.at) - WEEK_MS;
    let best: RankPoint | null = null;
    for (const point of series) {
        const distance = Math.abs(Date.parse(point.at) - target);
        if (
            distance <= WEEK_TOLERANCE_MS &&
            (best === null || distance < Math.abs(Date.parse(best.at) - target))
        ) {
            best = point;
        }
    }
    if (!best || best.salesRank <= 0) {
        return null;
    }
    return Math.round(((best.salesRank - latest.salesRank) / best.salesRank) * 100);
};

export const formatSold = (sold: Pick<NonNullable<ExploreRow['sold']>, 'isEstimate' | 'value'>) => {
    if (sold.isEstimate) {
        return `~${formatCount(sold.value)}`;
    }
    return isAmazonBucket(sold.value) ? `${formatCompact(sold.value)}+` : formatCount(sold.value);
};

// WARNING: Keepa's monthlySold is Amazon's bucket floor (50, 100 to 900, 1K, 2K); other figures are exact.
const isAmazonBucket = (value: number) =>
    value === 50 ||
    (value >= 100 && value < 1000 ? value % 100 === 0 : value >= 1000 && value % 1000 === 0);

export const formatAge = (days: number | null) => {
    if (days === null) {
        return MISSING_VALUE;
    }
    return days >= 365 ? `${(days / 365).toFixed(1)}y` : `${days}d`;
};

const soldPerMonth = (product: ExploreProduct) => {
    const reported = product.boughtInPastMonth;
    if (reported !== null && reported !== undefined) {
        return { isEstimate: false, value: reported };
    }
    const estimate = product.estimatedMonthlySales;
    return estimate === null ? null : { isEstimate: true, value: estimate };
};
