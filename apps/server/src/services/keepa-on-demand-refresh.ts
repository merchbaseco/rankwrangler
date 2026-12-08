import { and, count, eq, lte } from 'drizzle-orm';
import { env } from '@/config/env';
import { db } from '@/db/index';
import { keepaCapacityState } from '@/db/keepa-capacity-schema';
import { keepaHistoryRefreshQueue, type KeepaHistoryRefreshSource } from '@/db/schema';
import { KEEPA_DISPATCH_HOLD_MS } from '@/services/keepa-history-refresh';
import type { ReadTriggeredKeepaRefreshTier } from '@/services/keepa-refresh-policy';
import { estimateKeepaTokens } from '@/services/providers/keepa/keepa-capacity-policy';

export const KEEPA_ON_DEMAND_QUEUE_CAP = 200;
export const KEEPA_LONG_TAIL_ON_DEMAND_QUEUE_CAP = 50;

export type OnDemandKeepaEnqueueResult =
    | { readonly enqueued: true; readonly reason: 'queued' | 'promoted' }
    | {
          readonly enqueued: false;
          readonly reason:
              | 'keepa_not_configured'
              | 'already_queued'
              | 'queue_cap'
              | 'no_surplus_tokens';
      };

interface ExistingQueueRow {
    id: string;
    source: KeepaHistoryRefreshSource;
    attemptCount: number;
}

interface KeepaCapacitySnapshot {
    tokensLeft: number;
    refillRate: number;
    refillInMs: number;
    observedAt: Date;
    liveReserveTokens: number;
}

export interface EnqueueOnDemandKeepaRefreshDeps {
    isKeepaConfigured: () => boolean;
    getExistingQueueItem: (identity: {
        marketplaceId: string;
        asin: string;
    }) => Promise<ExistingQueueRow | null>;
    promoteQueueItem: (id: string, now: Date) => Promise<void>;
    countActiveOnDemandItems: (now: Date) => Promise<number>;
    getCapacitySnapshot: () => Promise<KeepaCapacitySnapshot | null>;
    insertOnDemandItem: (input: {
        marketplaceId: string;
        asin: string;
        now: Date;
    }) => Promise<void>;
    now?: () => Date;
}

const defaultDeps: EnqueueOnDemandKeepaRefreshDeps = {
    isKeepaConfigured: () => Boolean(env.RANKWRANGLER_KEEPA_API_KEY),
    getExistingQueueItem: async ({ marketplaceId, asin }) => {
        const [row] = await db
            .select({
                id: keepaHistoryRefreshQueue.id,
                source: keepaHistoryRefreshQueue.source,
                attemptCount: keepaHistoryRefreshQueue.attemptCount,
            })
            .from(keepaHistoryRefreshQueue)
            .where(
                and(
                    eq(keepaHistoryRefreshQueue.marketplaceId, marketplaceId),
                    eq(keepaHistoryRefreshQueue.asin, asin)
                )
            )
            .limit(1);
        return row ?? null;
    },
    promoteQueueItem: async (id, now) => {
        await db
            .update(keepaHistoryRefreshQueue)
            .set({ source: 'on_demand', updatedAt: now })
            .where(eq(keepaHistoryRefreshQueue.id, id));
    },
    countActiveOnDemandItems: async now => {
        const [row] = await db
            .select({ queued: count() })
            .from(keepaHistoryRefreshQueue)
            .where(
                and(
                    eq(keepaHistoryRefreshQueue.source, 'on_demand'),
                    lte(
                        keepaHistoryRefreshQueue.nextAttemptAt,
                        new Date(now.getTime() + KEEPA_DISPATCH_HOLD_MS)
                    )
                )
            );
        return row?.queued ?? 0;
    },
    getCapacitySnapshot: async () => {
        const [state] = await db
            .select({
                tokensLeft: keepaCapacityState.tokensLeft,
                refillRate: keepaCapacityState.refillRate,
                refillInMs: keepaCapacityState.refillInMs,
                observedAt: keepaCapacityState.observedAt,
                liveReserveTokens: keepaCapacityState.liveReserveTokens,
            })
            .from(keepaCapacityState)
            .limit(1);
        return state ?? null;
    },
    insertOnDemandItem: async ({ marketplaceId, asin, now }) => {
        await db
            .insert(keepaHistoryRefreshQueue)
            .values({
                marketplaceId,
                asin,
                source: 'on_demand',
                nextAttemptAt: now,
                lastError: null,
                updatedAt: now,
            })
            .onConflictDoNothing({
                target: [keepaHistoryRefreshQueue.marketplaceId, keepaHistoryRefreshQueue.asin],
            });
    },
    now: () => new Date(),
};

/**
 * Enqueues a read-triggered background Keepa refresh into the batched history queue with
 * `on_demand` priority. Promotes an existing `scheduled` row without duplicating it, bounds
 * queue depth, and requires surplus tokens above the live reserve for long-tail (`≥1M`) reads.
 */
export const enqueueOnDemandKeepaHistoryRefresh = async (
    {
        marketplaceId,
        asin,
        tier,
    }: {
        marketplaceId: string;
        asin: string;
        tier: ReadTriggeredKeepaRefreshTier;
    },
    deps: EnqueueOnDemandKeepaRefreshDeps = defaultDeps
): Promise<OnDemandKeepaEnqueueResult> => {
    if (!deps.isKeepaConfigured()) {
        return { enqueued: false, reason: 'keepa_not_configured' };
    }

    const now = deps.now?.() ?? new Date();
    const canonicalAsin = asin.trim().toUpperCase();
    const existing = await deps.getExistingQueueItem({ marketplaceId, asin: canonicalAsin });
    if (existing) {
        if (existing.source === 'on_demand' || existing.attemptCount > 0) {
            return { enqueued: false, reason: 'already_queued' };
        }
        await deps.promoteQueueItem(existing.id, now);
        return { enqueued: true, reason: 'promoted' };
    }

    const cap =
        tier === 'on_demand' ? KEEPA_LONG_TAIL_ON_DEMAND_QUEUE_CAP : KEEPA_ON_DEMAND_QUEUE_CAP;
    const activeOnDemand = await deps.countActiveOnDemandItems(now);
    if (activeOnDemand >= cap) {
        return { enqueued: false, reason: 'queue_cap' };
    }

    if (tier === 'on_demand' && !(await hasSurplusKeepaTokens(deps, now))) {
        return { enqueued: false, reason: 'no_surplus_tokens' };
    }

    await deps.insertOnDemandItem({ marketplaceId, asin: canonicalAsin, now });
    return { enqueued: true, reason: 'queued' };
};

const hasSurplusKeepaTokens = async (deps: EnqueueOnDemandKeepaRefreshDeps, now: Date) => {
    const state = await deps.getCapacitySnapshot();
    if (!state) {
        return true;
    }
    return estimateKeepaTokens(state, now) > state.liveReserveTokens;
};
