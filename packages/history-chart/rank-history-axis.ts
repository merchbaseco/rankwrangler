import { formatCompact } from './bsr-format';
import { type BsrTier, bsrTiers, tierRankRange } from './bsr-tier';

/** The rank chart's windows, oldest bound in days (null is everything stored). */
export const historyRanges = ['30d', '90d', '1y', 'all'] as const;

export type HistoryRange = (typeof historyRanges)[number];

export const historyRangeLabels: Readonly<Record<HistoryRange, string>> = {
    '30d': '30d',
    '90d': '90d',
    '1y': '1y',
    all: 'All',
};

export const historyRangeDays: Readonly<Record<HistoryRange, number | null>> = {
    '30d': 30,
    '90d': 90,
    '1y': 365,
    all: null,
};

export const isHistoryRange = (key: unknown): key is HistoryRange =>
    typeof key === 'string' && (historyRanges as readonly string[]).includes(key);

/**
 * How rank maps to height. `tiers` (the default) is one fixed axis for every
 * product: each tier gets the same band, so a height means the same rank on
 * every page. `fit` is a log axis padded around this product's own ranks, for
 * reading a narrow range closely.
 */
export const rankScales = ['tiers', 'fit'] as const;

export type RankScale = (typeof rankScales)[number];

export const rankScaleLabels: Readonly<Record<RankScale, string>> = {
    fit: 'Fit to data',
    tiers: 'Tier bands',
};

export const isRankScale = (key: unknown): key is RankScale =>
    typeof key === 'string' && (rankScales as readonly string[]).includes(key);

export interface RankAxis {
    readonly domain: readonly [number, number];
    readonly ticks: readonly { readonly value: number; readonly label: string }[];
    /** A rank's height on the axis, 0 at the floor (the best rank) to 1 at the top. */
    readonly fraction: (rank: number) => number;
}

/** The rank axis for a series on either scale: its domain, labelled ticks and mapping. */
export const rankAxis = (ranks: readonly number[], scale: RankScale): RankAxis => {
    switch (scale) {
        case 'tiers':
            return tierAxis();
        case 'fit': {
            const domain = rankDomain(ranks);
            const low = Math.log(domain[0]);
            const span = Math.log(domain[1]) - low || 1;
            return {
                domain,
                fraction: rank => (Math.log(rank) - low) / span,
                ticks: rankTicks(domain).map(value => ({ label: formatRankTick(value), value })),
            };
        }
        default: {
            const unhandled: never = scale;
            throw new Error(`Unhandled rank scale: ${String(unhandled)}`);
        }
    }
};

/** The tier axis's floor and ceiling; a rank past either pins to that edge. */
const TIER_AXIS_FLOOR = 1000;
const TIER_AXIS_CEILING = 5_000_000;

/** The tier axis's band edges, floor to ceiling: each tier's upper bound between. */
const tierEdges = [
    TIER_AXIS_FLOOR,
    ...bsrTiers.flatMap(tier => {
        const { max } = tierRankRange(tier);
        return max === null ? [] : [max];
    }),
    TIER_AXIS_CEILING,
];

/**
 * The fixed tier axis: every tier an equal band, log within it, from 1K at
 * the floor to 5M+ at the top, labelled at each tier's edge.
 */
const tierAxis = (): RankAxis => ({
    domain: [TIER_AXIS_FLOOR, TIER_AXIS_CEILING],
    fraction: rank => {
        const clamped = Math.min(Math.max(rank, TIER_AXIS_FLOOR), TIER_AXIS_CEILING);
        const index = Math.max(
            1,
            tierEdges.findIndex(edge => clamped <= edge)
        );
        const lower = tierEdges[index - 1] ?? TIER_AXIS_FLOOR;
        const upper = tierEdges[index] ?? TIER_AXIS_CEILING;
        return (
            (index - 1 + Math.log(clamped / lower) / Math.log(upper / lower)) /
            (tierEdges.length - 1)
        );
    },
    ticks: tierEdges.slice(1).map(value => ({
        label: value === TIER_AXIS_CEILING ? `${formatRankTick(value)}+` : formatRankTick(value),
        value,
    })),
});

/** Breathing room above and below the line on the log axis (×/÷ this factor). */
const DOMAIN_PAD = 1.6;
const DAY_MS = 86_400_000;

/**
 * The log-axis rank domain for a series: its best and worst rank padded by a
 * constant factor, so the line never touches the plot edges. Falls back to the
 * full tier span when there is nothing to plot.
 */
export const rankDomain = (ranks: readonly number[]): [number, number] => {
    const positive = ranks.filter(rank => rank > 0);
    if (positive.length === 0) {
        return [1000, 500_000];
    }
    const best = Math.min(...positive);
    const worst = Math.max(...positive);
    return [Math.max(1, Math.floor(best / DOMAIN_PAD)), Math.ceil(worst * DOMAIN_PAD)];
};

/**
 * Log-axis ticks inside the domain, labelled `1K`, `10K`, `100K`: powers of
 * ten, or the 1-2-5 steps when a narrow domain would hold only one.
 */
export const rankTicks = ([low, high]: readonly [number, number]): number[] => {
    const decades = ticksIn(low, high, [1]);
    return decades.length >= 2 ? decades : ticksIn(low, high, [1, 2, 5]);
};

const ticksIn = (low: number, high: number, steps: readonly number[]) => {
    const ticks: number[] = [];
    for (let decade = 10 ** Math.floor(Math.log10(low)); decade <= high; decade *= 10) {
        for (const step of steps) {
            const tick = decade * step;
            if (tick >= low && tick <= high) {
                ticks.push(tick);
            }
        }
    }
    return ticks;
};

export const formatRankTick = (value: number) => formatCompact(value);

export interface TierBand {
    readonly tier: BsrTier;
    readonly y1: number;
    readonly y2: number;
}

/** Each tier's rank span clipped to the domain, dropping tiers outside it. */
export const tierBands = ([low, high]: readonly [number, number]): TierBand[] =>
    bsrTiers.flatMap(tier => {
        const range = tierRankRange(tier);
        const y1 = Math.max(range.min, low);
        const y2 = Math.min(range.max ?? high, high);
        return y1 < y2 ? [{ tier, y1, y2 }] : [];
    });

/** The least height, in px, a tier band needs for its name, or it spills over the next. */
export const MIN_BAND_LABEL_PX = 14;

/**
 * X-axis ticks for a time span: weekly for a month or less (every other week
 * or sparser when `maxTicks` is tight), otherwise the first of each month,
 * thinned on the calendar (every 2, 3, 6 or 12 months counted from January)
 * so at most `maxTicks` labels fit and January always stays.
 */
export const timeTicks = (start: number, end: number, maxTicks = 13): number[] => {
    if (!(end > start)) {
        return [];
    }
    if (end - start <= 45 * DAY_MS) {
        const weeks: number[] = [];
        for (let tick = start + 3 * DAY_MS; tick < end; tick += 7 * DAY_MS) {
            weeks.push(tick);
        }
        const every = Math.ceil(weeks.length / Math.max(1, maxTicks));
        return weeks.filter((_, index) => index % every === 0);
    }
    const months: number[] = [];
    const cursor = new Date(start);
    cursor.setUTCDate(1);
    cursor.setUTCHours(0, 0, 0, 0);
    cursor.setUTCMonth(cursor.getUTCMonth() + 1);
    while (cursor.getTime() < end) {
        months.push(cursor.getTime());
        cursor.setUTCMonth(cursor.getUTCMonth() + 1);
    }
    const needed = Math.ceil(months.length / Math.max(1, maxTicks));
    const step = monthSteps.find(candidate => candidate >= needed) ?? 12 * Math.ceil(needed / 12);
    return months.filter(month => new Date(month).getUTCMonth() % step === 0);
};

const monthSteps = [1, 2, 3, 6, 12] as const;

/** `Oct` for a month tick, `Oct 3` for a weekly one. */
export const formatTimeTick = (value: number, spanMs: number) =>
    new Intl.DateTimeFormat('en-US', {
        timeZone: 'UTC',
        ...(spanMs <= 45 * DAY_MS ? { day: 'numeric', month: 'short' } : { month: 'short' }),
    }).format(new Date(value));
