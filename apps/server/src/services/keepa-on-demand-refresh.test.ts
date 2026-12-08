import { describe, expect, it, mock } from 'bun:test';
import {
    enqueueOnDemandKeepaHistoryRefresh,
    type EnqueueOnDemandKeepaRefreshDeps,
    KEEPA_LONG_TAIL_ON_DEMAND_QUEUE_CAP,
    KEEPA_ON_DEMAND_QUEUE_CAP,
} from './keepa-on-demand-refresh';

const marketplaceId = 'ATVPDKIKX0DER';
const now = new Date('2026-08-06T12:00:00.000Z');

describe('enqueueOnDemandKeepaHistoryRefresh', () => {
    it('promotes an existing scheduled queue item without duplicating it', async () => {
        const deps = createDeps({
            getExistingQueueItem: mock(async () => ({
                id: 'queue-1',
                source: 'scheduled' as const,
                attemptCount: 0,
            })),
        });

        const result = await enqueueOnDemandKeepaHistoryRefresh(
            { marketplaceId, asin: 'b012345678', tier: 'auto' },
            deps
        );

        expect(result).toEqual({ enqueued: true, reason: 'promoted' });
        expect(deps.promoteQueueItem).toHaveBeenCalledWith('queue-1', now);
        expect(deps.insertOnDemandItem).not.toHaveBeenCalled();
    });

    it('skips rows already marked on_demand or backing off after a failure', async () => {
        const alreadyOnDemand = createDeps({
            getExistingQueueItem: mock(async () => ({
                id: 'queue-1',
                source: 'on_demand' as const,
                attemptCount: 0,
            })),
        });
        expect(
            await enqueueOnDemandKeepaHistoryRefresh(
                { marketplaceId, asin: 'B012345678', tier: 'auto' },
                alreadyOnDemand
            )
        ).toEqual({ enqueued: false, reason: 'already_queued' });

        const backingOff = createDeps({
            getExistingQueueItem: mock(async () => ({
                id: 'queue-2',
                source: 'scheduled' as const,
                attemptCount: 2,
            })),
        });
        expect(
            await enqueueOnDemandKeepaHistoryRefresh(
                { marketplaceId, asin: 'B012345678', tier: 'auto' },
                backingOff
            )
        ).toEqual({ enqueued: false, reason: 'already_queued' });
    });

    it('enforces the stricter queue cap and surplus-token gate for >=1M on_demand reads', async () => {
        const atLongTailCap = createDeps({
            countActiveOnDemandItems: mock(async () => KEEPA_LONG_TAIL_ON_DEMAND_QUEUE_CAP),
        });
        expect(
            await enqueueOnDemandKeepaHistoryRefresh(
                { marketplaceId, asin: 'B012345678', tier: 'on_demand' },
                atLongTailCap
            )
        ).toEqual({ enqueued: false, reason: 'queue_cap' });
        expect(
            await enqueueOnDemandKeepaHistoryRefresh(
                { marketplaceId, asin: 'B012345678', tier: 'auto' },
                atLongTailCap
            )
        ).toEqual({ enqueued: true, reason: 'queued' });

        const noSurplus = createDeps({
            getCapacitySnapshot: mock(async () => ({
                tokensLeft: 80,
                refillRate: 20,
                refillInMs: 60_000,
                observedAt: now,
                liveReserveTokens: 100,
            })),
        });
        expect(
            await enqueueOnDemandKeepaHistoryRefresh(
                { marketplaceId, asin: 'B012345678', tier: 'on_demand' },
                noSurplus
            )
        ).toEqual({ enqueued: false, reason: 'no_surplus_tokens' });
        expect(noSurplus.insertOnDemandItem).not.toHaveBeenCalled();

        const withSurplus = createDeps({
            getCapacitySnapshot: mock(async () => ({
                tokensLeft: 180,
                refillRate: 20,
                refillInMs: 60_000,
                observedAt: now,
                liveReserveTokens: 100,
            })),
        });
        expect(
            await enqueueOnDemandKeepaHistoryRefresh(
                { marketplaceId, asin: 'B012345678', tier: 'on_demand' },
                withSurplus
            )
        ).toEqual({ enqueued: true, reason: 'queued' });
        expect(withSurplus.insertOnDemandItem).toHaveBeenCalledWith({
            marketplaceId,
            asin: 'B012345678',
            now,
        });
    });

    it('caps auto-tier read enqueues at KEEPA_ON_DEMAND_QUEUE_CAP', async () => {
        const atCap = createDeps({
            countActiveOnDemandItems: mock(async () => KEEPA_ON_DEMAND_QUEUE_CAP),
        });
        expect(
            await enqueueOnDemandKeepaHistoryRefresh(
                { marketplaceId, asin: 'B012345678', tier: 'auto' },
                atCap
            )
        ).toEqual({ enqueued: false, reason: 'queue_cap' });
    });
});

const createDeps = (
    overrides: Partial<EnqueueOnDemandKeepaRefreshDeps> = {}
): EnqueueOnDemandKeepaRefreshDeps => ({
    isKeepaConfigured: mock(() => true),
    getExistingQueueItem: mock(async () => null),
    promoteQueueItem: mock(async () => {}),
    countActiveOnDemandItems: mock(async () => 0),
    getCapacitySnapshot: mock(async () => ({
        tokensLeft: 250,
        refillRate: 20,
        refillInMs: 60_000,
        observedAt: now,
        liveReserveTokens: 100,
    })),
    insertOnDemandItem: mock(async () => {}),
    now: () => now,
    ...overrides,
});
