export const bsrTierKeys = ['elite', 'hot', 'strong', 'steady', 'slow'] as const;
export type BsrTier = (typeof bsrTierKeys)[number];

// WARNING: Copy of packages/history-chart/bsr-tier.ts; thresholds are inclusive and must change in both.
export const bsrTierMax = {
    elite: 25_000,
    hot: 100_000,
    strong: 300_000,
    steady: 1_000_000,
    slow: null,
} as const satisfies Record<BsrTier, number | null>;

export const bsrTierRange = (tier: BsrTier): Readonly<{ min: number; max: number | null }> => {
    const index = bsrTierKeys.indexOf(tier);
    const previous = index > 0 ? bsrTierMax[bsrTierKeys[index - 1]] : 0;
    return { min: (previous ?? 0) + 1, max: bsrTierMax[tier] };
};

export const classifyBsrTier = (rank: number | null | undefined): BsrTier => {
    if (rank === null || rank === undefined || rank <= 0) return 'slow';
    return (
        bsrTierKeys.find(tier => (bsrTierMax[tier] ?? Number.POSITIVE_INFINITY) >= rank) ?? 'slow'
    );
};

const HISTOGRAM_SPLITS = { elite: 6, hot: 3, strong: 3, steady: 5, slow: 7 } as const;
const HISTOGRAM_CEILING = 5_000_000;

const roundSignificant = (value: number) => {
    const magnitude = 10 ** Math.max(0, Math.floor(Math.log10(value)) - 1);
    return Math.round(value / magnitude) * magnitude;
};

export interface BsrHistogramBucket {
    readonly min: number;
    readonly bucketMax: number;
    readonly open: boolean;
    readonly tier: BsrTier;
}

export const bsrHistogramBuckets: readonly BsrHistogramBucket[] = bsrTierKeys.flatMap(tier => {
    const { min } = bsrTierRange(tier);
    const top = bsrTierMax[tier] ?? HISTOGRAM_CEILING;
    const splits = HISTOGRAM_SPLITS[tier];
    const ratio = (top / min) ** (1 / splits);
    return Array.from({ length: splits }, (_, index) => {
        const last = index === splits - 1;
        const upper = last ? top : roundSignificant(min * ratio ** (index + 1));
        const lower = index === 0 ? min - 1 : roundSignificant(min * ratio ** index);
        return { min: lower, bucketMax: upper, open: last && tier === 'slow', tier };
    });
});
