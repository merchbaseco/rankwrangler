import type { BuilderContext } from '@/dev-seed/types';

const RANK_BANDS = [
    { share: 0.13, min: 7_000, max: 25_000 },
    { share: 0.38, min: 25_001, max: 100_000 },
    { share: 0.3, min: 100_001, max: 300_000 },
    { share: 0.11, min: 300_001, max: 1_000_000 },
    { share: 0.08, min: 1_200_000, max: 5_000_000 },
] as const;

const DEMAND_RANK_SPAN = 24_000_000;

export interface SeedDemand {
    readonly rank: number | null;
    readonly demand: number;
}

export const drawSeedDemand = (context: BuilderContext, isRanked: boolean): SeedDemand => {
    if (!isRanked) {
        return { demand: 0.01, rank: null };
    }
    const roll = context.random.next();
    let cumulative = 0;
    const band =
        RANK_BANDS.find(candidate => {
            cumulative += candidate.share;
            return roll < cumulative;
        }) ?? RANK_BANDS[RANK_BANDS.length - 1];
    const rank = Math.round(
        Math.exp(context.random.between(Math.log(band.min), Math.log(band.max)))
    );
    const demand = 1 - Math.cbrt(Math.min(1, Math.max(0, rank - 9_000) / DEMAND_RANK_SPAN));
    return { demand: Math.min(1, Math.max(0.01, demand)), rank };
};

export const monthlySoldForRank = (rank: number | null) => {
    if (rank === null) {
        return null;
    }
    const slope = rank < 300_000 ? -0.9 : -2;
    const spread = 2 ** (2 * ((rank * GOLDEN_RATIO) % 1) - 1);
    const sold = 150 * (rank / 300_000) ** slope * spread;
    return sold < 50 ? null : badgeFloor(sold);
};

const GOLDEN_RATIO = 0.618_033_988_7;

const badgeFloor = (sold: number) => {
    if (sold < 100) {
        return 50;
    }
    const step = 10 ** Math.floor(Math.log10(sold));
    return Math.floor(sold / step) * step;
};

export const dropsForRank = (context: BuilderContext, rank: number | null, days: number) => {
    if (rank === null) {
        return 0;
    }
    const thirtyDay = 2400 / rank ** 0.45;
    return Math.max(0, Math.round(thirtyDay * (days / 30) * context.random.between(0.8, 1.2)));
};
