import { readSavedSalesCurve, US_CURVE_JOB } from '@/db/sales-curve-snapshot';
import { runTrackedJob } from './job-executions';
import { runBackground } from '@/db/index';
import { readSalesCurveObservations } from '@/db/sales-curve-observations';
import { createSwrCache } from '@/utils/swr-cache';
import { curveMedianSales, fitSalesCurve, type SalesCurveShape } from './sales-curve-fit';
import { buildSalesCurveReport } from './sales-curve-report';

const US_MARKETPLACE_ID = 'ATVPDKIKX0DER';

const freshMs = 6 * 3_600_000;
const staleMs = 24 * 3_600_000;
type Fit = Awaited<ReturnType<typeof fitCurrentSalesCurve>>;

export const createSalesCurveReader = () => {
    const cachedFit = createSwrCache<Fit>({
        freshMs,
        staleMs,
        maxEntries: 4,
        runRefresh: runBackground,
    });
    let latest: Fit | undefined;
    let restoring: Promise<void> | undefined;
    const restore = async () => {
        const saved = await readSavedSalesCurve(new Date(Date.now() - freshMs - staleMs));
        if (saved) {
            latest = saved;
            await cachedFit(US_MARKETPLACE_ID, async () => saved, Date.parse(saved.fittedAt));
        }
    };
    const restored = () =>
        (restoring ??= restore().catch(error => console.error('[Sales] Restore failed', error)));
    const read = async (marketplaceId = US_MARKETPLACE_ID) => {
        if (marketplaceId !== US_MARKETPLACE_ID) {
            return cachedFit(marketplaceId, () =>
                runBackground(() => fitCurrentSalesCurve(marketplaceId))
            );
        }
        await restored();
        return cachedFit(marketplaceId, () =>
            runBackground(async () => {
                latest = await runTrackedJob({
                    jobName: US_CURVE_JOB,
                    run: () => fitCurrentSalesCurve(marketplaceId),
                });
                return latest;
            })
        );
    };
    const display = async (marketplaceId: string) => {
        if (marketplaceId !== US_MARKETPLACE_ID) return (await read(marketplaceId)).curve;
        await restored();
        read().catch(error => console.error('[Sales] Fit failed', error));
        return latest && Date.now() - Date.parse(latest.fittedAt) < freshMs + staleMs
            ? latest.curve
            : null;
    };
    return { read, display };
};

export const { read: readSalesCurveFit, display: readDisplaySalesCurve } = createSalesCurveReader();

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
