import {
    curveBadgeShare,
    nextBadge,
    type SalesCurve,
    type SalesObservation,
} from './sales-curve-fit';

export const ACCURACY_RANGE_EDGES = [
    10_000, 20_000, 40_000, 60_000, 100_000, 150_000, 200_000, 300_000, 400_000, 500_000, 700_000, 1_000_000,
    3_000_000,
] as const;
const MIN_BIN_PRODUCTS = 8;

export const buildSalesCurveReport = (
    observations: readonly SalesObservation[],
    curve: SalesCurve
) => {
    const evidence = evidenceBins(observations).flatMap(({ bsr, rows }) => {
            const products = sum(rows);
            const badged = rows.filter(row => row.sold !== null);
            const badge = medianBadge(badged);
            return products >= MIN_BIN_PRODUCTS && sum(badged) * 2 >= products && badge !== null
                ? [
                      {
                          bsr: Math.round(bsr),
                          products,
                          typicalSales: Math.sqrt(badge * nextBadge(badge)),
                      },
                  ]
                : [];
        });
    const ranges = ACCURACY_RANGE_EDGES.slice(0, -1).flatMap((min, index) => {
        const max = ACCURACY_RANGE_EDGES[index + 1] ?? min;
        const rows = observations.filter(row => row.bsr >= min && row.bsr < max);
        const products = sum(rows);
        if (products === 0) {
            return [];
        }
        const expected = rows.reduce(
            (total, row) => total + row.count * curveBadgeShare(curve, row.bsr),
            0
        );
        return [
            {
                min,
                max,
                products,
                badged: sum(rows.filter(row => row.sold !== null)),
                expectedShare: expected / products,
            },
        ];
    });
    return { evidence, ranges };
};

const sum = (rows: readonly SalesObservation[]) =>
    rows.reduce((total, row) => total + row.count, 0);

const medianBadge = (rows: readonly SalesObservation[]) => {
    const sorted = [...rows].sort((a, b) => (a.sold ?? 0) - (b.sold ?? 0));
    let seen = 0;
    for (const row of sorted) {
        seen += row.count;
        if (seen * 2 >= sum(rows)) {
            return row.sold;
        }
    }
    return null;
};

const evidenceBins = (observations: readonly SalesObservation[]) => {
    const byRank = new Map<number, SalesObservation[]>();
    for (const row of observations) {
        byRank.set(row.bsr, [...(byRank.get(row.bsr) ?? []), row]);
    }
    const merged: Array<{ bsr: number; rows: SalesObservation[] }> = [];
    let pending: SalesObservation[] = [];
    for (const [, rows] of [...byRank].sort(([a], [b]) => a - b)) {
        pending = [...pending, ...rows];
        if (sum(pending) >= MIN_BIN_PRODUCTS) {
            merged.push({ bsr: meanRank(pending), rows: pending });
            pending = [];
        }
    }
    if (pending.length > 0) {
        merged.push({ bsr: meanRank(pending), rows: pending });
    }
    return merged;
};

const meanRank = (rows: readonly SalesObservation[]) =>
    Math.exp(rows.reduce((total, row) => total + row.count * Math.log(row.bsr), 0) / sum(rows));
