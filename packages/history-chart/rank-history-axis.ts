import { formatCompact } from './bsr-format';
import { type BsrTier, bsrTiers, tierRankRange } from './bsr-tier';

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
    readonly fraction: (rank: number) => number;
}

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

const TIER_AXIS_FLOOR = 1000;
const TIER_AXIS_CEILING = 5_000_000;

const tierEdges = [
    TIER_AXIS_FLOOR,
    ...bsrTiers.flatMap(tier => {
        const { max } = tierRankRange(tier);
        return max === null ? [] : [max];
    }),
    TIER_AXIS_CEILING,
];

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

const DOMAIN_PAD = 1.6;
const DAY_MS = 86_400_000;

export const rankDomain = (ranks: readonly number[]): [number, number] => {
    const positive = ranks.filter(rank => rank > 0);
    if (positive.length === 0) {
        return [1000, 500_000];
    }
    const best = Math.min(...positive);
    const worst = Math.max(...positive);
    return [Math.max(1, Math.floor(best / DOMAIN_PAD)), Math.ceil(worst * DOMAIN_PAD)];
};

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

export const tierBands = ([low, high]: readonly [number, number]): TierBand[] =>
    bsrTiers.flatMap(tier => {
        const range = tierRankRange(tier);
        const y1 = Math.max(range.min, low);
        const y2 = Math.min(range.max ?? high, high);
        return y1 < y2 ? [{ tier, y1, y2 }] : [];
    });

export const MIN_BAND_LABEL_PX = 14;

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

export const formatTimeTick = (value: number, spanMs: number) =>
    new Intl.DateTimeFormat('en-US', {
        timeZone: 'UTC',
        ...(spanMs <= 45 * DAY_MS ? { day: 'numeric', month: 'short' } : { month: 'short' }),
    }).format(new Date(value));
