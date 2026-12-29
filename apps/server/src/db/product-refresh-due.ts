import { type SQLWrapper, sql } from 'drizzle-orm';
import {
    KEEPA_BIWEEKLY_AUTO_BSR_THRESHOLD,
    KEEPA_BIWEEKLY_ENQUEUE_MIN_REFRESH_INTERVAL_MS,
    KEEPA_DAILY_AUTO_BSR_THRESHOLD,
    KEEPA_DAILY_ENQUEUE_MIN_REFRESH_INTERVAL_MS,
    KEEPA_TWICE_DAILY_AUTO_BSR_THRESHOLD,
    KEEPA_TWICE_DAILY_ENQUEUE_MIN_REFRESH_INTERVAL_MS,
    KEEPA_WEEKLY_AUTO_BSR_THRESHOLD,
    KEEPA_WEEKLY_ENQUEUE_MIN_REFRESH_INTERVAL_MS,
} from '@/services/keepa-refresh-policy';
import { SPAPI_REFRESH_POLICY_BUCKETS } from '@/services/spapi-refresh-policy';

// WARNING: these back partial indexes; build index and query from them, textually identical, no bound params
type ProductRefreshColumns = Readonly<{
    isMerchListing: SQLWrapper;
    amazonListingStatus: SQLWrapper;
    rootCategoryBsr: SQLWrapper;
    spApiFetchedAt: SQLWrapper;
    spApiResolvedAt: SQLWrapper;
    keepaFetchedAt: SQLWrapper;
    historyAdmissionState: SQLWrapper;
    createdAt: SQLWrapper;
}>;

export const spApiRefreshTracked = (c: ProductRefreshColumns) =>
    sql`(${c.isMerchListing} AND ${c.amazonListingStatus} = 'active' AND ${c.rootCategoryBsr} IS NOT NULL)`;

export const spApiRefreshDueAt = (c: ProductRefreshColumns) =>
    sql`(CASE WHEN ${c.spApiFetchedAt} IS NULL THEN '-infinity'::timestamp ${sql.join(
        SPAPI_REFRESH_POLICY_BUCKETS.map(bucket =>
            bucket.maxBsrExclusive === null
                ? sql`ELSE ${c.spApiFetchedAt} + ${interval(bucket.refreshAfterMs)}`
                : sql`WHEN ${c.rootCategoryBsr} < ${sql.raw(String(bucket.maxBsrExclusive))} THEN ${c.spApiFetchedAt} + ${interval(bucket.refreshAfterMs)}`
        ),
        sql` `
    )} END)`;

export const spApiBlindspotTracked = (c: ProductRefreshColumns) =>
    sql`(${c.amazonListingStatus} = 'active' AND ((${c.isMerchListing} AND ${c.rootCategoryBsr} IS NULL) OR (NOT ${c.isMerchListing} AND ${c.spApiFetchedAt} IS NULL AND ${c.spApiResolvedAt} IS NULL)))`;

export const spApiBlindspotDueAt = (c: ProductRefreshColumns) => {
    const latest = sql`GREATEST(${c.spApiFetchedAt}, ${c.spApiResolvedAt})`;
    const probationDue = sql`${latest} + (CASE WHEN ${latest} < ${c.createdAt} + ${interval(3 * day)} THEN ${interval(3 * day)} ELSE ${interval(14 * day)} END)`;
    return sql`(CASE WHEN ${latest} IS NULL THEN '-infinity'::timestamp WHEN ${probationDue} < ${c.createdAt} + ${interval(30 * day)} THEN ${probationDue} ELSE ${latest} + ${interval(30 * day)} END)`;
};

export const keepaRefreshTracked = (c: ProductRefreshColumns) =>
    sql`(${c.isMerchListing} AND ${c.amazonListingStatus} = 'active' AND ${c.historyAdmissionState} = 'admitted' AND ${c.rootCategoryBsr} < ${sql.raw(String(KEEPA_BIWEEKLY_AUTO_BSR_THRESHOLD))})`;

export const keepaRefreshInterval = (bsr: SQLWrapper) =>
    sql`(CASE WHEN ${bsr} < ${sql.raw(String(KEEPA_TWICE_DAILY_AUTO_BSR_THRESHOLD))} THEN ${interval(KEEPA_TWICE_DAILY_ENQUEUE_MIN_REFRESH_INTERVAL_MS)} WHEN ${bsr} < ${sql.raw(String(KEEPA_DAILY_AUTO_BSR_THRESHOLD))} THEN ${interval(KEEPA_DAILY_ENQUEUE_MIN_REFRESH_INTERVAL_MS)} WHEN ${bsr} < ${sql.raw(String(KEEPA_WEEKLY_AUTO_BSR_THRESHOLD))} THEN ${interval(KEEPA_WEEKLY_ENQUEUE_MIN_REFRESH_INTERVAL_MS)} ELSE ${interval(KEEPA_BIWEEKLY_ENQUEUE_MIN_REFRESH_INTERVAL_MS)} END)`;

export const keepaRefreshDueAt = (c: ProductRefreshColumns) =>
    sql`(COALESCE(${c.keepaFetchedAt}, '-infinity'::timestamp) + ${keepaRefreshInterval(c.rootCategoryBsr)})`;

export const keepaOverdueSince = (c: ProductRefreshColumns & { historyAdmittedAt: SQLWrapper }) =>
    sql`coalesce(${c.keepaFetchedAt} + ${keepaRefreshInterval(c.rootCategoryBsr)}, ${c.historyAdmittedAt}, ${c.createdAt})`;

const day = 86_400_000;

const interval = (ms: number) => sql.raw(`interval '${ms / 1000} seconds'`);
