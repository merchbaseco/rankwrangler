import { count, lte, sql } from 'drizzle-orm';
import { db } from '@/db/index';
import { keepaCapacityState } from '@/db/keepa-capacity-schema';
import { keepaHistoryRefreshQueue, products } from '@/db/schema';
import { HISTORY_OVERDUE_LIMIT_MS } from '@/services/product-history-overload';
import { keepaOverdueSince, keepaRefreshDueAt, keepaRefreshTracked } from '@/db/product-refresh-due';
import { KEEPA_DISPATCH_HOLD_MS } from '@/services/keepa-history-refresh';
import {
    KEEPA_TWICE_DAILY_AUTO_BSR_THRESHOLD,
    KEEPA_REFRESH_QUEUE_FALLBACK_TARGET,
    KEEPA_REFRESH_QUEUE_TARGET_MINUTES,
} from '@/services/keepa-refresh-policy';

export type KeepaScheduledRefreshCandidate = {
    marketplaceId: string;
    asin: string;
};

export const getKeepaScheduledRefreshCandidates = async ({
    limit,
    now = new Date(),
}: {
    limit: number;
    now?: Date;
}): Promise<KeepaScheduledRefreshCandidate[]> => {
    if (limit <= 0) {
        return [];
    }

    const late = new Date(now.getTime() - HISTORY_OVERDUE_LIMIT_MS);
    // WARNING: Keep "due" materialized, or ordering by BSR can walk the BSR range past every fresh Product.
    return await db.execute<KeepaScheduledRefreshCandidate>(sql`
        with due as materialized (
            select ${products.marketplaceId} "marketplaceId", ${products.asin} asin,
                ${products.rootCategoryBsr} bsr, ${products.createdAt} created_at,
                ${keepaOverdueSince(products)} due_at
            from ${products}
            where ${keepaRefreshTracked(products)}
                and ${keepaRefreshDueAt(products)} <= ${now.toISOString()}::timestamp
        )
        select "marketplaceId", asin from due
        where not exists (
            select 1 from ${keepaHistoryRefreshQueue} q
            where q.marketplace_id = due."marketplaceId" and q.asin = due.asin
        )
        order by (bsr < ${KEEPA_TWICE_DAILY_AUTO_BSR_THRESHOLD}) desc,
            case when due_at <= ${late.toISOString()}::timestamp then due_at end nulls last,
            bsr, created_at
        limit ${limit}`);
};

export const getKeepaRefreshQueueTarget = async () => {
    const [state] = await db
        .select({ refillRate: keepaCapacityState.refillRate })
        .from(keepaCapacityState);
    return state && state.refillRate > 0
        ? state.refillRate * KEEPA_REFRESH_QUEUE_TARGET_MINUTES
        : KEEPA_REFRESH_QUEUE_FALLBACK_TARGET;
};

// WARNING: Do not count items in failure backoff (up to a day), or failures make the queue look full.
export const countQueuedKeepaRefreshes = async (now = new Date()) => {
    const [row] = await db
        .select({ queued: count() })
        .from(keepaHistoryRefreshQueue)
        .where(
            lte(
                keepaHistoryRefreshQueue.nextAttemptAt,
                new Date(now.getTime() + KEEPA_DISPATCH_HOLD_MS)
            )
        );
    return row?.queued ?? 0;
};

export const enqueueKeepaScheduledRefreshCandidates = async (
    candidates: KeepaScheduledRefreshCandidate[]
) => {
    if (candidates.length === 0) {
        return 0;
    }

    const now = new Date();
    const rows = await db
        .insert(keepaHistoryRefreshQueue)
        .values(
            candidates.map(candidate => ({
                marketplaceId: candidate.marketplaceId,
                asin: candidate.asin,
                nextAttemptAt: now,
                lastError: null,
                updatedAt: now,
            }))
        )
        .onConflictDoNothing({
            target: [keepaHistoryRefreshQueue.marketplaceId, keepaHistoryRefreshQueue.asin],
        })
        .returning({
            id: keepaHistoryRefreshQueue.id,
        });

    return rows.length;
};
