import { eq, type SQL, sql } from 'drizzle-orm';
import {
    keepaRefreshDueAt,
    keepaRefreshInterval,
    keepaRefreshTracked,
    spApiBlindspotDueAt,
    spApiRefreshDueAt,
} from '@/db/product-refresh-due';
import {
    KEEPA_BIWEEKLY_AUTO_BSR_THRESHOLD,
    KEEPA_DAILY_AUTO_BSR_THRESHOLD,
    KEEPA_TWICE_DAILY_AUTO_BSR_THRESHOLD,
    KEEPA_WEEKLY_AUTO_BSR_THRESHOLD,
} from '@/services/keepa-refresh-policy';
import { KEEPA_ADMISSION_OVERLOAD_MIN_OVERDUE } from '@/services/product-history-overload';
import {
    BSR_THRESHOLD_1M,
    BSR_THRESHOLD_3M,
    BSR_THRESHOLD_200K,
    BSR_THRESHOLD_500K,
} from '@/services/spapi-refresh-policy';
import { db } from './index';
import { products } from './product-schema';
import { productStats } from './product-stats-schema';

export type ProductStats = typeof productStats.$inferSelect;
type StatsWriter = Pick<typeof db, 'execute' | 'insert' | 'update'>;

// WARNING: history admission must take this lock too, or admitted counts overlap or go missing
export const lockHistoryAdmission = (tx: Pick<typeof db, 'execute'>) =>
    tx.execute(sql`select pg_advisory_xact_lock(hashtextextended('product-history-admission', 0))`);

export const readProductStats = async (
    database: Pick<typeof db, 'select'> = db
): Promise<ProductStats | null> => {
    const [row] = await database.select().from(productStats).where(eq(productStats.id, 1));
    return row ?? null;
};

export const historyWaiting = sql`history_admission_state <> 'admitted'
    and amazon_listing_status = 'active' and is_merch_listing
    and root_category_bsr < ${sql.raw(String(KEEPA_BIWEEKLY_AUTO_BSR_THRESHOLD))}`;

export type RefreshBacklog = {
    daily: number;
    otherRanked: number;
    unranked: number;
};

const globalCounts = async (tx: StatsWriter, at: SQL) => {
    const [row] = await tx.execute<
        Pick<
            ProductStats,
            | 'products'
            | 'merch'
            | 'new24h'
            | 'merchWithHistory'
            | 'merchAwaitingFirst'
            | 'merchNotTracked'
            | 'merchMissingBsr'
            | 'spApiLt200k'
            | 'spApi200kTo500k'
            | 'spApi500kTo1m'
            | 'spApi1mTo3m'
            | 'spApiGte3m'
            | 'spApiNonAuto'
            | 'keepaOnDemand'
            | 'keepaMerchMissingBsr'
            | 'keepaNonMerch'
        > & { backlog: RefreshBacklog }
    >(sql`
        select count(*)::int products, count(*) filter (where merch)::int merch,
            json_build_object(
                'daily', count(*) filter (where merch and bsr < ${BSR_THRESHOLD_200K} and ranked_due < ${at}),
                'otherRanked', count(*) filter (where merch and bsr >= ${BSR_THRESHOLD_200K} and ranked_due < ${at}),
                'unranked', count(*) filter (where merch and bsr is null and unranked_due <= ${at})
            ) backlog,
            count(*) filter (where created_at>${at}-interval '24 hours')::int "new24h",
            count(*) filter (where merch and keepa_fetched_at is not null and not waiting)::int "merchWithHistory",
            count(*) filter (where tracked and keepa_fetched_at is null)::int "merchAwaitingFirst",
            count(*) filter (where merch and keepa_fetched_at is null and not tracked and not waiting)::int "merchNotTracked",
            count(*) filter (where merch and bsr is null)::int "merchMissingBsr",
            count(*) filter (where is_merch_listing and bsr<${BSR_THRESHOLD_200K})::int "spApiLt200k",
            count(*) filter (where is_merch_listing and bsr>=${BSR_THRESHOLD_200K}
                and bsr<${BSR_THRESHOLD_500K})::int "spApi200kTo500k",
            count(*) filter (where is_merch_listing and bsr>=${BSR_THRESHOLD_500K}
                and bsr<${BSR_THRESHOLD_1M})::int "spApi500kTo1m",
            count(*) filter (where is_merch_listing and bsr>=${BSR_THRESHOLD_1M}
                and bsr<${BSR_THRESHOLD_3M})::int "spApi1mTo3m",
            count(*) filter (where is_merch_listing and bsr>=${BSR_THRESHOLD_3M})::int "spApiGte3m",
            count(*) filter (where not is_merch_listing or bsr is null)::int "spApiNonAuto",
            count(*) filter (where is_merch_listing and bsr>=${KEEPA_BIWEEKLY_AUTO_BSR_THRESHOLD})::int "keepaOnDemand",
            count(*) filter (where is_merch_listing and bsr is null)::int "keepaMerchMissingBsr",
            count(*) filter (where not is_merch_listing)::int "keepaNonMerch"
        from (
            select is_merch_listing, root_category_bsr bsr, keepa_fetched_at, created_at,
                ${spApiRefreshDueAt(products)} ranked_due,
                ${spApiBlindspotDueAt(products)} unranked_due,
                is_merch_listing and amazon_listing_status='active' merch,
                (${keepaRefreshTracked(products)} and root_category_bsr is not null) tracked,
                (${historyWaiting} and root_category_bsr is not null) waiting
            from products
        ) p`);
    return row;
};

export const hasPopulationCountSince = async (
    tx: Pick<typeof db, 'execute'>,
    since: Date,
    now: Date
) => {
    const [result] = await tx.execute<{ found: boolean }>(sql`
        select exists (select 1 from job_executions
            where job_name='refresh-product-stats' and status='success'
                and started_at between ${since.toISOString()}::timestamp and ${now.toISOString()}::timestamp
                and output->>'population'='true') found`);
    return result.found;
};

const operationalCounts = async (tx: StatsWriter, at: SQL, population: boolean) => {
    const tracked = population
        ? sql`
            select count(*) filter (where root_category_bsr<${KEEPA_TWICE_DAILY_AUTO_BSR_THRESHOLD})::int "historyTwiceDaily",
                count(*) filter (where root_category_bsr>=${KEEPA_TWICE_DAILY_AUTO_BSR_THRESHOLD}
                    and root_category_bsr<${KEEPA_DAILY_AUTO_BSR_THRESHOLD})::int "historyDaily",
                count(*) filter (where root_category_bsr>=${KEEPA_DAILY_AUTO_BSR_THRESHOLD}
                    and root_category_bsr<${KEEPA_WEEKLY_AUTO_BSR_THRESHOLD})::int "historyWeekly",
                count(*) filter (where root_category_bsr>=${KEEPA_WEEKLY_AUTO_BSR_THRESHOLD})::int "historyBiweekly"
            from products where ${keepaRefreshTracked(products)}
        `
        : sql`
            select history_twice_daily "historyTwiceDaily", history_daily "historyDaily",
                history_weekly "historyWeekly", history_biweekly "historyBiweekly"
            from product_stats where id=1`;
    const [row] = await tx.execute<{
        historyTwiceDaily: number;
        historyDaily: number;
        historyWeekly: number;
        historyBiweekly: number;
        keepaWaitingDaily: number;
        keepaWaitingWeekly: number;
        keepaWaitingBiweekly: number;
        historyOverdue: number;
        oldest: string | null;
    }>(sql`
        with tracked as (
            ${tracked}
        ), waiting as (
            select count(*) filter (where root_category_bsr<${KEEPA_DAILY_AUTO_BSR_THRESHOLD})::int "keepaWaitingDaily",
                count(*) filter (where root_category_bsr>=${KEEPA_DAILY_AUTO_BSR_THRESHOLD}
                    and root_category_bsr<${KEEPA_WEEKLY_AUTO_BSR_THRESHOLD})::int "keepaWaitingWeekly",
                count(*) filter (where root_category_bsr>=${KEEPA_WEEKLY_AUTO_BSR_THRESHOLD})::int "keepaWaitingBiweekly"
            from products where ${historyWaiting}
        ), due as (
            select coalesce(keepa_fetched_at + ${keepaRefreshInterval(products.rootCategoryBsr)},
                history_admitted_at, created_at) due_at
            from products where ${keepaRefreshTracked(products)} and ${keepaRefreshDueAt(products)} <= ${at}
        ), overdue as (
            select count(*)::int "historyOverdue", coalesce(
                (array_agg(due_at order by due_at))[${sql.raw(String(KEEPA_ADMISSION_OVERLOAD_MIN_OVERDUE))}],
                min(due_at))::text oldest from due where due_at<=${at}
        ) select * from tracked cross join waiting cross join overdue
    `);
    const { oldest, ...counts } = row;
    return { ...counts, historyOldestOverdueAt: oldest ? new Date(oldest + 'Z') : null };
};

export const refreshProductStats = async (
    tx: StatsWriter,
    now: Date,
    mode: 'full' | 'population' | 'queues' = 'full'
) => {
    const at = sql`${now.toISOString()}::timestamp`;
    const global = mode === 'full' ? await globalCounts(tx, at) : null;
    const [calls] = await tx.execute<{ providerCalls: ProductStats['providerCalls'] }>(
        sql`select (${providerCalls(at)}) "providerCalls"`
    );
    await lockHistoryAdmission(tx);
    const operational = await operationalCounts(tx, at, mode !== 'queues');
    if (!global) {
        await tx
            .update(productStats)
            .set({ ...operational, ...calls })
            .where(eq(productStats.id, 1));
        return;
    }
    const { backlog, ...catalog } = global;
    const snapshot = { ...catalog, ...operational, ...calls, observedAt: now };
    await tx
        .insert(productStats)
        .values({ id: 1, ...snapshot })
        .onConflictDoUpdate({ target: productStats.id, set: snapshot });
    return backlog;
};

const providerCalls = (at: SQL) => sql`
    select coalesce(jsonb_agg(c order by c.provider, c."calls24h" desc), '[]'::jsonb) from (
        select provider, operation,
            count(*) filter (where attempted_at>${at}-interval '1 hour')::int "calls1h",
            count(*)::int "calls24h",
            count(*) filter (where status_code=429)::int "throttled24h",
            count(distinct floor(extract(epoch from (${at} - attempted_at)) / 3600))
                filter (where is_error and status_code is distinct from 429)::int "errorHours24h",
            count(*) filter (where is_error and status_code is distinct from 429)::int "errors24h"
        from provider_attempts
        where attempted_at>${at}-interval '24 hours' and attempted_at<=${at} and operation not like '%token'
        group by provider, operation
    ) c`;
