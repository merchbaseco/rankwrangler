import {
    getReadTriggeredKeepaRefreshDecision,
    KEEPA_FETCH_SUCCESS_GUARD_INTERVAL_MS,
    type ReadTriggeredKeepaRefreshTier,
} from '@/services/keepa-refresh-policy';
import type { HistoryMetricResult } from '@/services/product-history-agent';
import type { ProductInfo } from '@/types';

export const HISTORY_COVERAGE_TOLERANCE_MS = 7 * 24 * 60 * 60 * 1000;

export type ProductHistoryReadPlan =
    | { readonly action: 'serve' }
    | {
          readonly action: 'serve_and_refresh_background';
          readonly tier: ReadTriggeredKeepaRefreshTier;
      }
    | { readonly action: 'wait' };

export type HistoryDecisionProduct = Pick<
    ProductInfo,
    'amazonListingStatus' | 'isMerchListing' | 'rootCategoryBsr' | 'dateFirstAvailable' | 'keepa'
>;

export const resolveProductHistoryReadPlan = ({
    product,
    refresh,
    points,
    latestImportAt,
    coverageStartAt,
    now,
}: {
    product: HistoryDecisionProduct;
    refresh: boolean;
    points: HistoryMetricResult['points'];
    latestImportAt: string | null;
    coverageStartAt?: Date;
    now: Date;
}): ProductHistoryReadPlan => {
    const keepaFetchedAt = parseTimestamp(product.keepa?.fetchedAt ?? latestImportAt);

    if (!keepaFetchedAt) {
        if (
            !refresh &&
            isHistoryWindowCovered({
                points,
                coverageStartAt,
                keepaFetchedAt: null,
                keepaFirstTrackedAt: product.keepa?.firstTrackedAt,
                dateFirstAvailable: product.dateFirstAvailable,
            })
        ) {
            return { action: 'serve' };
        }
        return { action: 'wait' };
    }

    if (refresh) {
        const guardCutoff = now.getTime() - KEEPA_FETCH_SUCCESS_GUARD_INTERVAL_MS;
        return keepaFetchedAt.getTime() <= guardCutoff ? { action: 'wait' } : { action: 'serve' };
    }

    const decision = getReadTriggeredKeepaRefreshDecision({
        amazonListingStatus: product.amazonListingStatus,
        isMerchListing: product.isMerchListing,
        rootCategoryBsr: product.rootCategoryBsr ?? product.keepa?.currentRootCategoryBsr ?? null,
        keepaFetchedAt,
        now,
    });
    if (decision.shouldRefresh) {
        return { action: 'serve_and_refresh_background', tier: decision.tier };
    }

    return { action: 'serve' };
};

export const isHistoryWindowCovered = ({
    points,
    coverageStartAt,
    keepaFetchedAt,
    keepaFirstTrackedAt,
    dateFirstAvailable,
}: {
    points: HistoryMetricResult['points'];
    coverageStartAt?: Date;
    keepaFetchedAt?: string | null;
    keepaFirstTrackedAt?: string | null;
    dateFirstAvailable?: string | null;
}) => {
    // Every initial Keepa ingestion fetches full backwards history and later syncs merge forward.
    if (keepaFetchedAt) {
        return true;
    }
    if (points.length === 0) {
        return false;
    }
    if (!coverageStartAt) {
        return true;
    }

    const effectiveStartMs = resolveEffectiveCoverageStartMs({
        coverageStartAt,
        keepaFirstTrackedAt,
        dateFirstAvailable,
    });
    const toleratedStartMs = effectiveStartMs + HISTORY_COVERAGE_TOLERANCE_MS;
    return points.some(point => Date.parse(point.observedAt) <= toleratedStartMs);
};

const resolveEffectiveCoverageStartMs = ({
    coverageStartAt,
    keepaFirstTrackedAt,
    dateFirstAvailable,
}: {
    coverageStartAt: Date;
    keepaFirstTrackedAt?: string | null;
    dateFirstAvailable?: string | null;
}) => {
    const origin = parseTimestamp(keepaFirstTrackedAt) ?? parseTimestamp(dateFirstAvailable);
    return origin ? Math.max(coverageStartAt.getTime(), origin.getTime()) : coverageStartAt.getTime();
};

const parseTimestamp = (value: string | null | undefined) => {
    if (!value) {
        return null;
    }
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
};
