import type { RouterOutputs } from '@/lib/trpc';

export type SalesCurve = NonNullable<RouterOutputs['api']['app']['product']['salesCurve']['curve']>;

// WARNING: pass the current rank, not an average: the curve is fitted against Keepa's current rank.
export const estimateMonthlySales = (
    salesRank: number | null | undefined,
    curve: SalesCurve | null
): number | null => {
    if (!curve || salesRank === null || salesRank === undefined || salesRank <= 0) {
        return null;
    }
    return Math.max(1, Math.round(curveMonthlySales(curve, salesRank)));
};

// WARNING: same math as the server's curveMedianSales; change both together.
export const curveMonthlySales = (curve: SalesCurve, salesRank: number) => {
    const first = Math.log(curve.knots[0]);
    const second = Math.log(curve.knots[1]);
    const [atFirst, atSecond] = curve.logSalesAtKnots;
    const x = Math.log(salesRank);
    if (x < first) {
        return Math.exp(atFirst + curve.headSlope * (x - first));
    }
    if (x > second) {
        return Math.exp(atSecond + curve.tailSlope * (x - second));
    }
    return Math.exp(atFirst + ((atSecond - atFirst) * (x - first)) / (second - first));
};

export const formatSalesPace = (monthly: number) => {
    const daily = monthly / 30;
    if (daily >= 1.5) {
        return `≈${Math.round(daily)} a day`;
    }
    if (daily >= 0.75) {
        return '≈1 a day';
    }
    return `≈1 every ${Math.max(2, Math.round(1 / daily))} days`;
};
