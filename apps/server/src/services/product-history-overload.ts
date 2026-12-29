import type { ProductStats } from '@/db/product-stats';

export const HISTORY_OVERDUE_LIMIT_MS = 7 * 86_400_000;
export const KEEPA_ADMISSION_OVERLOAD_MIN_OVERDUE = 100;

export const getHistoryAdmissionOverload = (
    stats: Pick<ProductStats, 'historyOverdue' | 'historyOldestOverdueAt'>,
    now: Date
) => ({
    overdueCount: stats.historyOverdue,
    oldestOverdueAt: stats.historyOldestOverdueAt,
    newAdmissionsPaused:
        stats.historyOverdue >= KEEPA_ADMISSION_OVERLOAD_MIN_OVERDUE &&
        stats.historyOldestOverdueAt !== null &&
        now.getTime() - stats.historyOldestOverdueAt.getTime() >= HISTORY_OVERDUE_LIMIT_MS,
});
