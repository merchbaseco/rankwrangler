import { formatCompact } from '@/features/bsr/bsr-format';
import { type BsrTier, bsrTiers, tierRankRange } from '@/features/bsr/bsr-tier';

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
 * How rank maps to height: log (the default) gives 50K against 70K as much
 * room as 500K against 700K; linear from zero shows raw distance.
 */
export const rankScales = ['log', 'linear'] as const;

export type RankScale = (typeof rankScales)[number];

export const rankScaleLabels: Readonly<Record<RankScale, string>> = {
    linear: 'Linear',
    log: 'Log',
};

export const isRankScale = (key: unknown): key is RankScale =>
    typeof key === 'string' && (rankScales as readonly string[]).includes(key);

export interface RankAxis {
    readonly domain: readonly [number, number];
    readonly ticks: readonly number[];
    /** A rank's height on the axis, 0 at the floor (the best rank) to 1 at the top. */
    readonly fraction: (rank: number) => number;
}

/** The rank axis for a series on either scale: its domain, labelled ticks and mapping. */
export const rankAxis = (ranks: readonly number[], scale: RankScale): RankAxis => {
    switch (scale) {
        case 'linear': {
            const { domain, ticks } = linearRankScale(ranks);
            return { domain, fraction: rank => rank / domain[1], ticks };
        }
        case 'log': {
            const domain = rankDomain(ranks);
            const low = Math.log(domain[0]);
            const span = Math.log(domain[1]) - low || 1;
            return {
                domain,
                fraction: rank => (Math.log(rank) - low) / span,
                ticks: rankTicks(domain),
            };
        }
        default: {
            const unhandled: never = scale;
            throw new Error(`Unhandled rank scale: ${String(unhandled)}`);
        }
    }
};

/** About this many steps up the linear axis, each a 1-2-5 multiple. */
const LINEAR_TICK_TARGET = 5;
/** Headroom over the worst rank on the linear axis, so the line never touches the top. */
const LINEAR_HEADROOM = 1.08;

/**
 * The linear rank axis: zero up to the worst rank with headroom, rounded up to
 * a whole 1-2-5 step so the top gridline closes the plot, with a tick per step.
 */
export const linearRankScale = (
    ranks: readonly number[]
): { domain: [number, number]; ticks: number[] } => {
    const positive = ranks.filter(rank => rank > 0);
    const top = (positive.length > 0 ? Math.max(...positive) : 500_000) * LINEAR_HEADROOM;
    const step = niceStep(top / LINEAR_TICK_TARGET);
    const steps = Math.ceil(top / step);
    return {
        domain: [0, steps * step],
        ticks: Array.from({ length: steps + 1 }, (_, index) => index * step),
    };
};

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
 * X-axis ticks for a time span: weekly for a month or less, otherwise the
 * first of each month, thinned on the calendar (every 2, 3, 6 or 12 months
 * counted from January) so at most 13 labels fit and January always stays.
 */
export const timeTicks = (start: number, end: number): number[] => {
    if (!(end > start)) {
        return [];
    }
    if (end - start <= 45 * DAY_MS) {
        const ticks: number[] = [];
        for (let tick = start + 3 * DAY_MS; tick < end; tick += 7 * DAY_MS) {
            ticks.push(tick);
        }
        return ticks;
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
    const needed = Math.ceil(months.length / 13);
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

/** The 1-2-5 step at or above `raw`. */
const niceStep = (raw: number) => {
    const power = 10 ** Math.floor(Math.log10(Math.max(raw, 1)));
    const mantissa = raw / power;
    return (mantissa <= 1 ? 1 : mantissa <= 2 ? 2 : mantissa <= 5 ? 5 : 10) * power;
};
