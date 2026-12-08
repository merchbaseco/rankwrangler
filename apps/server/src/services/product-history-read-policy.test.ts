import { describe, expect, it } from 'bun:test';
import type { HistoryPoint } from './product-history-agent';
import {
    type HistoryDecisionProduct,
    isHistoryWindowCovered,
    resolveProductHistoryReadPlan,
} from './product-history-read-policy';

const now = new Date('2026-08-06T12:00:00.000Z');

describe('isHistoryWindowCovered', () => {
    it('treats any product with an accepted Keepa import as backwards-covered', () => {
        expect(
            isHistoryWindowCovered({
                points: [],
                coverageStartAt: new Date('2026-05-08T12:00:00.000Z'),
                keepaFetchedAt: '2026-08-05T12:00:00.000Z',
            })
        ).toBeTrue();
    });

    it('accounts for newer listings and sparse 7-day gaps when keepaFetchedAt is absent', () => {
        // Listing first tracked 30 days ago while caller asks for 90 days.
        expect(
            isHistoryWindowCovered({
                points: [createPoint('2026-07-12T00:00:00.000Z')],
                coverageStartAt: new Date('2026-05-08T12:00:00.000Z'),
                keepaFetchedAt: null,
                keepaFirstTrackedAt: '2026-07-08T00:00:00.000Z',
            })
        ).toBeTrue();

        // Point within 7-day tolerance of window start.
        expect(
            isHistoryWindowCovered({
                points: [createPoint('2026-05-14T00:00:00.000Z')],
                coverageStartAt: new Date('2026-05-08T12:00:00.000Z'),
                keepaFetchedAt: null,
            })
        ).toBeTrue();

        // Point far after both window start and listing origin.
        expect(
            isHistoryWindowCovered({
                points: [createPoint('2026-07-20T00:00:00.000Z')],
                coverageStartAt: new Date('2026-05-08T12:00:00.000Z'),
                keepaFetchedAt: null,
                dateFirstAvailable: '2025-01-01T00:00:00.000Z',
            })
        ).toBeFalse();
    });
});

describe('resolveProductHistoryReadPlan', () => {
    it('serves stored history without Keepa work when within the product tier cadence', () => {
        // 300k–600k weekly tier, fetched 3 days ago (>12h old, still within 7d cadence).
        const product = createProduct({
            rootCategoryBsr: 450_000,
            keepaFetchedAt: '2026-08-03T12:00:00.000Z',
        });

        expect(
            resolveProductHistoryReadPlan({
                product,
                refresh: false,
                points: [createPoint('2026-07-25T00:00:00.000Z')],
                latestImportAt: '2026-08-03T12:00:00.000Z',
                coverageStartAt: new Date('2026-05-08T12:00:00.000Z'),
                now,
            })
        ).toEqual({ action: 'serve' });
    });

    it('serves stored history and schedules background refresh when past tier cadence', () => {
        const overdueAuto = createProduct({
            rootCategoryBsr: 120_000,
            keepaFetchedAt: '2026-08-03T12:00:00.000Z',
        });
        expect(
            resolveProductHistoryReadPlan({
                product: overdueAuto,
                refresh: false,
                points: [createPoint('2026-08-03T00:00:00.000Z')],
                latestImportAt: '2026-08-03T12:00:00.000Z',
                coverageStartAt: new Date('2026-05-08T12:00:00.000Z'),
                now,
            })
        ).toEqual({ action: 'serve_and_refresh_background', tier: 'auto' });

        const overdueLongTail = createProduct({
            rootCategoryBsr: 1_500_000,
            keepaFetchedAt: '2026-07-15T12:00:00.000Z',
        });
        expect(
            resolveProductHistoryReadPlan({
                product: overdueLongTail,
                refresh: false,
                points: [createPoint('2026-07-15T00:00:00.000Z')],
                latestImportAt: '2026-07-15T12:00:00.000Z',
                coverageStartAt: new Date('2026-05-08T12:00:00.000Z'),
                now,
            })
        ).toEqual({ action: 'serve_and_refresh_background', tier: 'on_demand' });
    });

    it('waits only when a product has never been fetched from Keepa', () => {
        const cold = createProduct({ keepaFetchedAt: null });
        expect(
            resolveProductHistoryReadPlan({
                product: cold,
                refresh: false,
                points: [],
                latestImportAt: null,
                coverageStartAt: new Date('2026-05-08T12:00:00.000Z'),
                now,
            })
        ).toEqual({ action: 'wait' });
    });

    it('serves without refreshing for non-Merch or missing-BSR products that already have Keepa data', () => {
        const nonMerch = createProduct({
            isMerchListing: false,
            rootCategoryBsr: 5_000,
            keepaFetchedAt: '2026-01-01T00:00:00.000Z',
        });
        expect(
            resolveProductHistoryReadPlan({
                product: nonMerch,
                refresh: false,
                points: [createPoint('2026-01-01T00:00:00.000Z')],
                latestImportAt: '2026-01-01T00:00:00.000Z',
                now,
            })
        ).toEqual({ action: 'serve' });
    });
});

const createPoint = (observedAt: string): HistoryPoint => ({
    categoryId: 7_141_123_011,
    categoryName: 'Clothing',
    observedAt,
    keepaMinutes: 82_624_320,
    value: 12_345,
    isMissing: false,
});

const createProduct = ({
    amazonListingStatus = 'active',
    isMerchListing = true,
    rootCategoryBsr = 100_000,
    keepaFetchedAt,
}: {
    amazonListingStatus?: 'active' | 'deleted';
    isMerchListing?: boolean;
    rootCategoryBsr?: number | null;
    keepaFetchedAt: string | null;
}): HistoryDecisionProduct => ({
    amazonListingStatus,
    isMerchListing,
    rootCategoryBsr,
    dateFirstAvailable: '2026-01-01T00:00:00.000Z',
    keepa: keepaFetchedAt
        ? {
              fetchedAt: keepaFetchedAt,
              sourceUpdatedAt: keepaFetchedAt,
              firstTrackedAt: '2026-01-01T00:00:00.000Z',
              rootCategoryId: 7_141_123_011,
              currentRootCategoryBsr: rootCategoryBsr,
              currentNewPrice: null,
              monthlySold: null,
              averageRootCategoryBsr30: null,
              averageRootCategoryBsr90: null,
              salesRankDrops: { days30: null, days90: null, days180: null, days365: null },
          }
        : null,
});
