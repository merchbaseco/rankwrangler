import { describe, expect, it, mock } from 'bun:test';
import type { ProductInfo } from '@/types';
import type { OperationRecord } from './operations';
import type { AgentHistoryResponse } from './product-history-agent';
import { getProductHistorySurface } from './product-history-surface';

describe('Product-history request surface', () => {
    it('returns stored history immediately with no Keepa work when within tier cadence', async () => {
        const enqueueOnDemandKeepaHistoryRefresh = mock(async () => ({
            enqueued: true as const,
            reason: 'queued' as const,
        }));
        const deps = {
            getRequiredProduct: mock(async () =>
                createProduct({
                    rootCategoryBsr: 450_000,
                    keepaFetchedAt: '2026-08-03T12:00:00.000Z',
                })
            ),
            getProductHistoryPoints: mock(async () => ({
                latestImportAt: '2026-08-03T12:00:00.000Z',
                categoryNames: {},
                points: [createPoint('2026-07-20T00:00:00.000Z', 450_000)],
            })),
            enqueueOnDemandKeepaHistoryRefresh,
            ensureProductHistoryWork: mock(async () => {
                await Promise.resolve();
                throw new Error('stored history within cadence must not block');
            }),
            getOperationById: mock(async () => null),
            getLatestProductHistoryOperation: mock(async () => null),
            sleep: mock(async () => undefined),
            now: () => new Date('2026-08-06T12:01:00.000Z'),
        };

        // 90-day request on a newer listing fetched 3 days ago (>12h, within 7d weekly tier).
        const response = (await getProductHistorySurface(
            {
                marketplaceId: 'ATVPDKIKX0DER',
                asin: 'B012345678',
                metrics: ['bsr'],
                limit: 5000,
                days: 90,
                format: 'agent',
                bucket: 'day',
                refresh: false,
                ownerMerchbaseUserId: 'mbu_test',
            },
            deps
        )) as AgentHistoryResponse;

        expect(response.status).toBe('ready');
        expect(response.series.bsr?.buckets.length).toBeGreaterThan(0);
        expect(response).not.toHaveProperty('operation');
        expect(deps.ensureProductHistoryWork.mock.calls).toHaveLength(0);
        expect(enqueueOnDemandKeepaHistoryRefresh.mock.calls).toHaveLength(0);
    });

    it('returns stored history immediately and queues a background refresh when past tier cadence', async () => {
        const enqueueOnDemandKeepaHistoryRefresh = mock(async () => ({
            enqueued: true as const,
            reason: 'queued' as const,
        }));
        const deps = {
            getRequiredProduct: mock(async () =>
                createProduct({
                    rootCategoryBsr: 120_000,
                    keepaFetchedAt: '2026-08-03T12:00:00.000Z',
                })
            ),
            getProductHistoryPoints: mock(async () => ({
                latestImportAt: '2026-08-03T12:00:00.000Z',
                categoryNames: {},
                points: [createPoint('2026-08-03T11:00:00.000Z', 120_000)],
            })),
            enqueueOnDemandKeepaHistoryRefresh,
            ensureProductHistoryWork: mock(async () => {
                await Promise.resolve();
                throw new Error('stale stored history must not block');
            }),
            getOperationById: mock(async () => null),
            getLatestProductHistoryOperation: mock(async () => null),
            sleep: mock(async () => undefined),
            now: () => new Date('2026-08-06T12:01:00.000Z'),
        };

        const response = (await getProductHistorySurface(
            {
                marketplaceId: 'ATVPDKIKX0DER',
                asin: 'B012345678',
                metrics: ['bsr'],
                limit: 5000,
                days: 90,
                format: 'agent',
                bucket: 'day',
                refresh: false,
                ownerMerchbaseUserId: 'mbu_test',
            },
            deps
        )) as AgentHistoryResponse;

        expect(response.status).toBe('ready');
        expect(response.series.bsr?.buckets).toContainEqual(['2026-08-03', 120_000]);
        expect(deps.ensureProductHistoryWork.mock.calls).toHaveLength(0);
        expect(enqueueOnDemandKeepaHistoryRefresh.mock.calls).toEqual([
            [{ marketplaceId: 'ATVPDKIKX0DER', asin: 'B012345678', tier: 'auto' }],
        ]);
    });

    it('waits for Keepa when a Product has never had history collected', async () => {
        const operation = createPendingOperation();
        let historyReadCount = 0;
        let operationReadCount = 0;
        const deps = {
            getRequiredProduct: mock(async () => createProduct({ keepaFetchedAt: null })),
            getProductHistoryPoints: mock(async () => {
                await Promise.resolve();
                historyReadCount += 1;
                return {
                    latestImportAt: historyReadCount > 1 ? '2026-08-06T12:00:00.000Z' : null,
                    categoryNames: {},
                    points:
                        historyReadCount > 1
                            ? [createPoint('2026-07-20T11:00:00.000Z', 12_345)]
                            : [],
                };
            }),
            enqueueOnDemandKeepaHistoryRefresh: mock(async () => ({
                enqueued: false as const,
                reason: 'already_queued' as const,
            })),
            ensureProductHistoryWork: mock(async () => ({
                operation,
                created: true,
                dispatched: true,
            })),
            getOperationById: mock(async () => {
                await Promise.resolve();
                operationReadCount += 1;
                return operationReadCount === 1
                    ? operation
                    : ({
                          ...operation,
                          status: 'completed',
                          resource: {
                              type: 'productHistory',
                              marketplaceId: operation.input.marketplaceId,
                              asin: operation.input.asin,
                          },
                          completedAt: new Date('2026-08-06T12:00:00.000Z'),
                          updatedAt: new Date('2026-08-06T12:00:00.000Z'),
                      } satisfies OperationRecord);
            }),
            getLatestProductHistoryOperation: mock(async () => null),
            sleep: mock(async () => undefined),
            now: () => new Date('2026-08-06T12:01:00.000Z'),
        };

        const response = (await getProductHistorySurface(
            {
                marketplaceId: 'ATVPDKIKX0DER',
                asin: 'B012345678',
                metrics: ['bsr'],
                limit: 5000,
                days: 365,
                startAt: new Date('2026-01-01T00:00:00.000Z'),
                format: 'agent',
                bucket: 'day',
                refresh: false,
                ownerMerchbaseUserId: 'mbu_test',
            },
            deps
        )) as AgentHistoryResponse;

        expect(response.status).toBe('ready');
        expect(response.freshness).toEqual({
            stale: false,
            updatedAt: '2026-08-06T12:00:00.000Z',
        });
        expect(deps.ensureProductHistoryWork.mock.calls).toHaveLength(1);
        expect(deps.getOperationById.mock.calls).toHaveLength(2);
    });

    it('returns an empty history when a valid cold Product has no provider history', async () => {
        const operation = {
            ...createPendingOperation(),
            status: 'completed' as const,
            error: {
                code: 'RESOURCE_NOT_FOUND' as const,
                message: 'Product history is unavailable for this Product.',
            },
            completedAt: new Date('2026-08-06T12:00:00.000Z'),
            updatedAt: new Date('2026-08-06T12:00:00.000Z'),
        };
        const deps = {
            getRequiredProduct: mock(async () => createProduct({ keepaFetchedAt: null })),
            getProductHistoryPoints: mock(async () => ({
                latestImportAt: null,
                categoryNames: {},
                points: [],
            })),
            enqueueOnDemandKeepaHistoryRefresh: mock(async () => ({
                enqueued: false as const,
                reason: 'already_queued' as const,
            })),
            ensureProductHistoryWork: mock(async () => ({
                operation: createPendingOperation(),
                created: true,
                dispatched: true,
            })),
            getOperationById: mock(async () => operation),
            getLatestProductHistoryOperation: mock(async () => null),
            sleep: mock(async () => undefined),
            now: () => new Date('2026-08-06T12:01:00.000Z'),
        };

        const response = (await getProductHistorySurface(
            {
                marketplaceId: 'ATVPDKIKX0DER',
                asin: 'B012345678',
                metrics: ['bsr'],
                limit: 5000,
                days: 365,
                format: 'agent',
                bucket: 'day',
                refresh: false,
                ownerMerchbaseUserId: 'mbu_test',
            },
            deps
        )) as AgentHistoryResponse;

        expect(response.status).toBe('empty');
        expect(response.freshness).toEqual({ stale: true, updatedAt: null });
        expect(deps.ensureProductHistoryWork.mock.calls).toHaveLength(1);
    });

    it('still waits for explicit refresh when stored history is older than the 12-hour guard', async () => {
        const operation = createPendingOperation();
        let historyReadCount = 0;
        const deps = {
            getRequiredProduct: mock(async () =>
                createProduct({ keepaFetchedAt: '2026-08-04T12:00:00.000Z' })
            ),
            getProductHistoryPoints: mock(async () => {
                await Promise.resolve();
                historyReadCount += 1;
                const isFresh = historyReadCount > 1;
                return {
                    latestImportAt: isFresh
                        ? '2026-08-06T12:00:00.000Z'
                        : '2026-08-04T12:00:00.000Z',
                    categoryNames: {},
                    points: [
                        createPoint(
                            isFresh ? '2026-08-06T11:00:00.000Z' : '2026-08-04T11:00:00.000Z',
                            isFresh ? 12_345 : 22_222
                        ),
                    ],
                };
            }),
            enqueueOnDemandKeepaHistoryRefresh: mock(async () => ({
                enqueued: false as const,
                reason: 'already_queued' as const,
            })),
            ensureProductHistoryWork: mock(async () => ({
                operation,
                created: true,
                dispatched: true,
            })),
            getOperationById: mock(async () => ({
                ...operation,
                status: 'completed' as const,
                resource: {
                    type: 'productHistory' as const,
                    marketplaceId: operation.input.marketplaceId,
                    asin: operation.input.asin,
                },
                completedAt: new Date('2026-08-06T12:00:00.000Z'),
                updatedAt: new Date('2026-08-06T12:00:00.000Z'),
            })),
            getLatestProductHistoryOperation: mock(async () => null),
            sleep: mock(async () => undefined),
            now: () => new Date('2026-08-06T12:01:00.000Z'),
        };

        const response = (await getProductHistorySurface(
            {
                marketplaceId: 'ATVPDKIKX0DER',
                asin: 'B012345678',
                metrics: ['bsr'],
                limit: 5000,
                days: 365,
                format: 'agent',
                bucket: 'day',
                refresh: true,
                ownerMerchbaseUserId: 'mbu_test',
            },
            deps
        )) as AgentHistoryResponse;

        expect(response.status).toBe('ready');
        expect(response.series.bsr?.buckets).toContainEqual(['2026-08-06', 12_345]);
        expect(deps.ensureProductHistoryWork.mock.calls).toHaveLength(1);
    });
});

const createPoint = (observedAt: string, value: number) => ({
    categoryId: 7_141_123_011,
    categoryName: 'Clothing',
    observedAt,
    keepaMinutes: 82_624_320,
    value,
    isMissing: false,
});

const createProduct = ({
    rootCategoryBsr = 100_000,
    keepaFetchedAt,
}: {
    rootCategoryBsr?: number | null;
    keepaFetchedAt: string | null;
}): ProductInfo => ({
    asin: 'B012345678',
    marketplaceId: 'ATVPDKIKX0DER',
    dateFirstAvailable: '2026-07-01T00:00:00.000Z',
    title: 'Seasonal shirt',
    brand: 'Example brand',
    isMerchListing: true,
    amazonListingStatus: 'active',
    bullet1: null,
    bullet2: null,
    rootCategoryId: 7_141_123_011,
    rootCategoryBsr,
    rootCategoryDisplayName: 'Clothing',
    thumbnail: { status: 'unavailable' },
    keepa: keepaFetchedAt
        ? {
              fetchedAt: keepaFetchedAt,
              sourceUpdatedAt: keepaFetchedAt,
              firstTrackedAt: '2026-07-01T00:00:00.000Z',
              rootCategoryId: 7_141_123_011,
              currentRootCategoryBsr: rootCategoryBsr,
              currentNewPrice: null,
              monthlySold: null,
              averageRootCategoryBsr30: null,
              averageRootCategoryBsr90: null,
              salesRankDrops: { days30: null, days90: null, days180: null, days365: null },
          }
        : null,
    freshness: { stale: false, updatedAt: '2026-08-06T12:00:00.000Z' },
});

const createPendingOperation = (): Extract<OperationRecord, { type: 'productHistoryRefresh' }> => ({
    id: '11111111-1111-4111-8111-111111111111',
    type: 'productHistoryRefresh',
    status: 'pending',
    targetKey: 'ATVPDKIKX0DER:B012345678',
    input: {
        marketplaceId: 'ATVPDKIKX0DER',
        asin: 'B012345678',
        days: 3650,
        ownerMerchbaseUserId: 'mbu_test',
    },
    resource: null,
    error: null,
    dispatchedAt: new Date('2026-08-06T12:00:00.000Z'),
    startedAt: null,
    completedAt: null,
    createdAt: new Date('2026-08-06T12:00:00.000Z'),
    updatedAt: new Date('2026-08-06T12:00:00.000Z'),
});
