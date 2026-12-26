import { keepaDailyBudget } from '@/services/keepa-daily-budget';
import { and, inArray, ne, sql } from 'drizzle-orm';
import { db } from '@/db/index';
import {
    hasPopulationCountSince,
    historyWaiting,
    lockHistoryAdmission,
    readProductStats,
} from '@/db/product-stats';
import { products } from '@/db/schema';
import {
    KEEPA_DAILY_AUTO_BSR_THRESHOLD,
    KEEPA_TWICE_DAILY_AUTO_BSR_THRESHOLD,
    KEEPA_WEEKLY_AUTO_BSR_THRESHOLD,
} from '@/services/keepa-refresh-policy';
import { getHistoryAdmissionOverload } from '@/services/product-history-overload';

export const PRODUCT_STATS_MAX_AGE_MS = 30 * 60_000;
// WARNING: locking the ordered scan directly makes Postgres walk the entire ranked catalog on an empty queue.
export const historyCandidateQuery = sql`
    with picked as materialized (
        select id from products where ${historyWaiting}
        order by root_category_bsr, created_at, id limit 100
    )
    select id, root_category_bsr as bsr from products join picked using (id)
    where ${historyWaiting}
    order by root_category_bsr, created_at, id for update of products`;

type HistoryAdmissionCapacity = Readonly<{ refillRate: number; productCost: number }>;
type Cadence = 'twiceDaily' | 'daily' | 'weekly' | 'biweekly';

export const getHistoryAdmissionForecast = ({
    twiceDaily,
    daily,
    weekly,
    biweekly,
    productCost,
    refillRate,
}: {
    twiceDaily: number;
    daily: number;
    weekly: number;
    biweekly: number;
    productCost: number;
    refillRate: number;
}) => ({
    // WARNING: Cohort names mislead: twiceDaily (<50k) refreshes daily, daily (50k-300k) every 2 days.
    projectedDailyTokens: (twiceDaily + daily / 2 + weekly / 7 + biweekly / 14) * productCost,
    protectedDailyTokens: keepaDailyBudget(refillRate).history,
});

export const admitProductHistory = async (
    capacity: HistoryAdmissionCapacity | null,
    now = new Date()
) => {
    if (
        !capacity ||
        !Number.isFinite(capacity.refillRate) ||
        capacity.refillRate <= 0 ||
        !Number.isFinite(capacity.productCost) ||
        capacity.productCost <= 0
    ) {
        return { admitted: 0, paused: 0, reason: 'capacity_unknown' } as const;
    }
    return db.transaction(async tx => {
        await lockHistoryAdmission(tx);
        const stats = await readProductStats(tx);
        const since = new Date(now.getTime() - PRODUCT_STATS_MAX_AGE_MS);
        if (
            !stats ||
            (stats.observedAt < since && !(await hasPopulationCountSince(tx, since, now)))
        ) {
            return { admitted: 0, paused: 0, reason: 'counts_unknown' } as const;
        }
        const overload = getHistoryAdmissionOverload(stats, now);
        const forecast = getHistoryAdmissionForecast({
            twiceDaily: stats.historyTwiceDaily,
            daily: stats.historyDaily,
            weekly: stats.historyWeekly,
            biweekly: stats.historyBiweekly,
            ...capacity,
        });
        const candidates = await tx.execute<{ id: string; bsr: number }>(historyCandidateQuery);
        const admitIds: string[] = [];
        const pauseIds: string[] = [];
        let projectedDailyTokens = forecast.projectedDailyTokens;
        const admittedBy: Record<Cadence, number> = {
            twiceDaily: 0,
            daily: 0,
            weekly: 0,
            biweekly: 0,
        };
        for (const candidate of candidates) {
            const cadence = cadenceOf(candidate.bsr);
            const cost =
                capacity.productCost *
                { twiceDaily: 1, daily: 0.5, weekly: 1 / 7, biweekly: 1 / 14 }[cadence];
            const canAdmit =
                !overload.newAdmissionsPaused &&
                projectedDailyTokens + cost < forecast.protectedDailyTokens;
            if (canAdmit) {
                admitIds.push(candidate.id);
                projectedDailyTokens += cost;
                admittedBy[cadence]++;
            } else {
                pauseIds.push(candidate.id);
            }
        }
        const admitted = admitIds.length;
        if (pauseIds.length) {
            await tx
                .update(products)
                .set({ historyAdmissionState: 'paused', historyAdmissionReason: 'capacity' })
                .where(
                    and(
                        inArray(products.id, pauseIds),
                        ne(products.historyAdmissionState, 'paused')
                    )
                );
        }
        if (admitted > 0) {
            await tx
                .update(products)
                .set({
                    historyAdmissionState: 'admitted',
                    historyAdmissionReason: 'capacity',
                    historyAdmittedAt: now,
                })
                .where(inArray(products.id, admitIds));
            const admittedUnder300k = admittedBy.twiceDaily + admittedBy.daily;
            await tx.execute(sql`update product_stats set
                history_twice_daily=history_twice_daily+${admittedBy.twiceDaily},
                history_daily=history_daily+${admittedBy.daily},
                history_weekly=history_weekly+${admittedBy.weekly},
                history_biweekly=history_biweekly+${admittedBy.biweekly},
                keepa_waiting_daily=greatest(0,keepa_waiting_daily-${admittedUnder300k}),
                keepa_waiting_weekly=greatest(0,keepa_waiting_weekly-${admittedBy.weekly}),
                keepa_waiting_biweekly=greatest(0,keepa_waiting_biweekly-${admittedBy.biweekly})`);
        }
        return {
            admitted,
            paused: pauseIds.length,
            overdueCount: overload.overdueCount,
            projectedDailyTokens,
            protectedDailyTokens: forecast.protectedDailyTokens,
            reason: 'evaluated',
        } as const;
    });
};

const cadenceOf = (bsr: number): Cadence =>
    bsr < KEEPA_TWICE_DAILY_AUTO_BSR_THRESHOLD
        ? 'twiceDaily'
        : bsr < KEEPA_DAILY_AUTO_BSR_THRESHOLD
          ? 'daily'
          : bsr < KEEPA_WEEKLY_AUTO_BSR_THRESHOLD
            ? 'weekly'
            : 'biweekly';
