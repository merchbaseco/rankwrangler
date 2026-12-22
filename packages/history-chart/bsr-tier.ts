export const bsrTiers = ['elite', 'hot', 'strong', 'steady', 'slow'] as const;

export type BsrTier = (typeof bsrTiers)[number];

export interface BsrTierDefinition {
    readonly key: BsrTier;
    readonly label: string;
    readonly max: number | null;
    readonly rangeLabel: string;
}

export const bsrTierDefinitions: Readonly<Record<BsrTier, BsrTierDefinition>> = {
    elite: { key: 'elite', label: 'Elite', max: 25_000, rangeLabel: '≤25K' },
    hot: { key: 'hot', label: 'Hot', max: 100_000, rangeLabel: '≤100K' },
    strong: { key: 'strong', label: 'Strong', max: 300_000, rangeLabel: '≤300K' },
    steady: { key: 'steady', label: 'Steady', max: 1_000_000, rangeLabel: '≤1M' },
    slow: { key: 'slow', label: 'Slow', max: null, rangeLabel: '1M+' },
};

export const classifyBsr = (salesRank: number | null | undefined): BsrTier => {
    if (salesRank === null || salesRank === undefined || salesRank <= 0) {
        return 'slow';
    }
    for (const tier of bsrTiers) {
        const { max } = bsrTierDefinitions[tier];
        if (max === null || salesRank <= max) {
            return tier;
        }
    }
    return 'slow';
};

export const tierClassName = (tier: BsrTier) => `tier-${tier}` as const;

export const tierRankRange = (tier: BsrTier): { min: number; max: number | null } => {
    const index = bsrTiers.indexOf(tier);
    const previous = index > 0 ? bsrTiers[index - 1] : undefined;
    const previousMax = previous ? bsrTierDefinitions[previous].max : 0;
    return { min: (previousMax ?? 0) + 1, max: bsrTierDefinitions[tier].max };
};

export const tierSalesRankSpan = (
    tiers: Iterable<BsrTier>
): { min: number; max?: number } | undefined => {
    const selected = bsrTiers.filter(tier => new Set(tiers).has(tier));
    const first = selected[0];
    const last = selected.at(-1);
    if (!(first && last)) {
        return undefined;
    }
    const max = tierRankRange(last).max;
    return max === null
        ? { min: tierRankRange(first).min }
        : { min: tierRankRange(first).min, max };
};

export const rankStrength = (rank: number | null | undefined): number | null =>
    rank === null || rank === undefined || rank <= 0
        ? null
        : Math.min(1, Math.max(0, (Math.log(6_000_000) - Math.log(rank)) / Math.log(10_000)));
