import { TRPCError } from '@trpc/server';
import { getLatestProductHistoryOperation, getOperationById } from '@/db/operations';
import { getProductHistoryPoints } from '@/services/keepa';
import type { KeepaHistoryMetricKey } from '@/services/keepa-history-metrics';
import { enqueueOnDemandKeepaHistoryRefresh } from '@/services/keepa-on-demand-refresh';
import {
    type ProductHistoryBucket,
    resolveAgentHistoryWindow,
} from '@/services/product-history-buckets';
import { ensureProductHistoryWork } from '@/services/product-history-operations';
import {
    type HistoryDecisionProduct,
    resolveProductHistoryReadPlan,
} from '@/services/product-history-read-policy';
import {
    awaitProductHistoryRetrieval,
    buildProductHistoryFreshness,
    type ProductHistoryRetrievalDeps,
} from '@/services/product-history-retrieval';
import { buildMetricHistoryResponse } from '@/services/product-history-surface-response';
import { getRequiredProduct } from './product-retrieval';

export const productHistoryMetrics = ['bsr', 'price'] as const;
export const productHistoryFormats = ['points', 'legacy', 'agent'] as const;

const PRODUCT_HISTORY_PRODUCT_CACHE_MAX_AGE_MS = 100 * 365 * 24 * 60 * 60 * 1000;

export type ProductHistoryMetric = (typeof productHistoryMetrics)[number];
export type ProductHistoryFormat = (typeof productHistoryFormats)[number];

interface ProductHistorySurfaceInputBase {
    marketplaceId: string;
    asin: string;
    metric?: KeepaHistoryMetricKey;
    metrics?: ProductHistoryMetric[];
    categoryId?: number;
    startAt?: Date;
    endAt?: Date;
    limit: number;
    days: number;
    bucket: ProductHistoryBucket;
    refresh: boolean;
    ownerMerchbaseUserId: string;
    signal?: AbortSignal;
    timeoutMs?: number;
}

export type ProductHistorySurfaceInput =
    | (ProductHistorySurfaceInputBase & { format: 'points' })
    | (ProductHistorySurfaceInputBase & { format: 'legacy' | 'agent' });

type ProductHistoryMetricInput = Extract<
    ProductHistorySurfaceInput,
    { format: 'legacy' | 'agent' }
>;

export interface ProductHistorySurfaceDeps {
    getRequiredProduct: typeof getRequiredProduct;
    getProductHistoryPoints: typeof getProductHistoryPoints;
    enqueueOnDemandKeepaHistoryRefresh?: typeof enqueueOnDemandKeepaHistoryRefresh;
    ensureProductHistoryWork: typeof ensureProductHistoryWork;
    getOperationById: typeof getOperationById;
    getLatestProductHistoryOperation: typeof getLatestProductHistoryOperation;
    sleep: ProductHistoryRetrievalDeps['sleep'];
    now?: () => Date;
}

const defaultDeps: ProductHistorySurfaceDeps = {
    getRequiredProduct,
    getProductHistoryPoints,
    enqueueOnDemandKeepaHistoryRefresh,
    ensureProductHistoryWork,
    getOperationById,
    getLatestProductHistoryOperation,
    sleep: async delayMs => {
        await new Promise(resolve => setTimeout(resolve, delayMs));
    },
    now: () => new Date(),
};

export const getProductHistorySurface = async (
    input: ProductHistorySurfaceInput,
    deps: ProductHistorySurfaceDeps = defaultDeps
) => {
    const canonicalInput = { ...input, asin: input.asin.trim().toUpperCase() };
    const product = await deps.getRequiredProduct({
        marketplaceId: canonicalInput.marketplaceId,
        asin: canonicalInput.asin,
        maxAgeMs: PRODUCT_HISTORY_PRODUCT_CACHE_MAX_AGE_MS,
    });

    if (canonicalInput.format === 'points') {
        return await getPointsHistory(canonicalInput, product, deps);
    }

    return await getMetricHistory(canonicalInput, product, deps);
};

const getPointsHistory = async (
    input: ProductHistorySurfaceInput,
    product: HistoryDecisionProduct,
    deps: ProductHistorySurfaceDeps
) => {
    if (!input.metric) {
        throw new TRPCError({
            code: 'BAD_REQUEST',
            message: 'metric is required for points history format',
        });
    }

    const readPoints = () =>
        deps.getProductHistoryPoints({
            marketplaceId: input.marketplaceId,
            asin: input.asin,
            metric: input.metric as KeepaHistoryMetricKey,
            categoryId: input.categoryId,
            startAt: input.startAt,
            endAt: input.endAt,
            limit: input.limit,
        });

    let result = await readPoints();
    const now = getNow(deps);
    const plan = resolveProductHistoryReadPlan({
        product,
        refresh: input.refresh,
        points: result.points,
        latestImportAt: result.latestImportAt,
        coverageStartAt: input.startAt,
        now,
    });

    if (plan.action === 'wait') {
        await awaitProductHistoryRetrieval(input, getRetrievalDeps(deps));
        result = await readPoints();
    } else if (plan.action === 'serve_and_refresh_background') {
        scheduleBackgroundHistoryRefresh(input, plan.tier, deps);
    }

    const freshness = buildProductHistoryFreshness(
        plan.action === 'wait'
            ? [result.latestImportAt]
            : [product.keepa?.fetchedAt ?? null, result.latestImportAt],
        getNow(deps)
    );
    const { latestImportAt: _latestImportAt, ...history } = result;
    return { ...history, freshness };
};

const getMetricHistory = async (
    input: ProductHistoryMetricInput,
    product: HistoryDecisionProduct,
    deps: ProductHistorySurfaceDeps
) => {
    const requestedMetrics = normalizeRequestedMetrics(input.metrics);
    const now = getNow(deps);
    const agentWindow =
        input.format === 'agent'
            ? resolveAgentHistoryWindow({
                  startAt: input.startAt,
                  endAt: input.endAt,
                  days: input.days,
                  now,
              })
            : null;

    let metricEntries = await loadMetricEntries({ input, requestedMetrics, agentWindow, deps });
    const primaryResult = metricEntries.find(
        ([metric]) => metric === resolvePrimaryMetric(requestedMetrics)
    )?.[1];

    const initialFreshness = buildProductHistoryFreshness(
        [product.keepa?.fetchedAt ?? null, ...metricEntries.map(([, result]) => result.latestImportAt)],
        now
    );
    const plan = resolveProductHistoryReadPlan({
        product,
        refresh: input.refresh,
        points: primaryResult?.points ?? [],
        latestImportAt: initialFreshness.updatedAt,
        coverageStartAt: agentWindow?.startAt ?? input.startAt,
        now,
    });

    if (plan.action === 'wait') {
        await awaitProductHistoryRetrieval(input, getRetrievalDeps(deps));
        metricEntries = await loadMetricEntries({ input, requestedMetrics, agentWindow, deps });
    } else if (plan.action === 'serve_and_refresh_background') {
        scheduleBackgroundHistoryRefresh(input, plan.tier, deps);
    }

    const freshness =
        plan.action === 'wait'
            ? buildProductHistoryFreshness(
                  metricEntries.map(([, result]) => result.latestImportAt),
                  getNow(deps)
              )
            : initialFreshness;
    return buildMetricHistoryResponse({
        input,
        requestedMetrics,
        agentWindow,
        metricEntries,
        freshness,
    });
};

const scheduleBackgroundHistoryRefresh = (
    input: Pick<ProductHistorySurfaceInput, 'marketplaceId' | 'asin'>,
    tier: 'auto' | 'on_demand',
    deps: ProductHistorySurfaceDeps
) => {
    const enqueue = deps.enqueueOnDemandKeepaHistoryRefresh ?? enqueueOnDemandKeepaHistoryRefresh;
    void enqueue({ marketplaceId: input.marketplaceId, asin: input.asin, tier }).catch(error => {
        console.error('[Product History] Background refresh enqueue failed:', error);
    });
};

const getRetrievalDeps = (deps: ProductHistorySurfaceDeps): ProductHistoryRetrievalDeps => ({
    ensureProductHistoryWork: deps.ensureProductHistoryWork,
    getOperationById: deps.getOperationById,
    getLatestProductHistoryOperation: deps.getLatestProductHistoryOperation,
    sleep: deps.sleep,
    now: deps.now,
});
const getNow = (deps: ProductHistorySurfaceDeps) => deps.now?.() ?? new Date();
const normalizeRequestedMetrics = (metrics: ProductHistoryMetric[] | undefined) =>
    metrics && metrics.length > 0 ? Array.from(new Set(metrics)) : (['bsr'] as ProductHistoryMetric[]);
const resolvePrimaryMetric = (metrics: ProductHistoryMetric[]) =>
    metrics.includes('bsr') ? 'bsr' : (metrics[0] ?? 'bsr');
const resolveKeepaMetric = (metric: ProductHistoryMetric): KeepaHistoryMetricKey =>
    metric === 'bsr' ? 'bsrMain' : 'priceNew';
const loadMetricEntries = ({
    input,
    requestedMetrics,
    agentWindow,
    deps,
}: {
    input: ProductHistoryMetricInput;
    requestedMetrics: ProductHistoryMetric[];
    agentWindow: { startAt: Date; endAt: Date } | null;
    deps: ProductHistorySurfaceDeps;
}) => {
    return Promise.all(
        requestedMetrics.map(async metric => {
            const result = await deps.getProductHistoryPoints({
                marketplaceId: input.marketplaceId,
                asin: input.asin,
                metric: resolveKeepaMetric(metric),
                startAt: agentWindow?.startAt ?? input.startAt,
                endAt: agentWindow?.endAt ?? input.endAt,
                limit: input.limit,
            });

            return [metric, result] as const;
        })
    );
};
