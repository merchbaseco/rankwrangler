import { runBackground } from '@/db/index';
import { readSalesCurveObservations } from '@/db/sales-curve-observations';
import { createSwrCache } from '@/utils/swr-cache';
import { curveMedianSales, fitSalesCurve, type SalesCurveShape } from './sales-curve-fit';
import { buildSalesCurveReport } from './sales-curve-report';

const US_MARKETPLACE_ID = 'ATVPDKIKX0DER';

const cachedFit = createSwrCache<Awaited<ReturnType<typeof fitCurrentSalesCurve>>>({
    freshMs: 6 * 3_600_000,
    staleMs: 24 * 3_600_000,
    maxEntries: 4,
    runRefresh: runBackground,
});

export const readSalesCurveFit = (marketplaceId = US_MARKETPLACE_ID) =>
    cachedFit(marketplaceId, () => fitCurrentSalesCurve(marketplaceId));

export const readSalesCurve = async (marketplaceId = US_MARKETPLACE_ID) => {
    const { report: _report, ...curve } = await readSalesCurveFit(marketplaceId);
    return curve;
};

// WARNING: estimatedMonthlySalesColumn is the same estimate in SQL; change both or they disagree.
export const estimateMonthlySales = (curve: SalesCurveShape | null, rank: number | null) => {
    if (!curve || rank === null || rank <= 0) {
        return null;
    }
    return Math.max(1, Math.round(curveMedianSales(curve, rank)));
};

const fitCurrentSalesCurve = async (marketplaceId: string) => {
    const observations = await readSalesCurveObservations(marketplaceId);
    const curve = fitSalesCurve(observations);
    const count = (badged: boolean) =>
        observations.reduce(
            (sum, row) => sum + ((row.sold !== null) === badged ? row.count : 0),
            0
        );
    return {
        curve,
        report: curve && buildSalesCurveReport(observations, curve),
        fittedAt: new Date().toISOString(),
        products: count(true) + count(false),
        badged: count(true),
    };
};
