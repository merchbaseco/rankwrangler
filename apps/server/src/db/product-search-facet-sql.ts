import { type SQL, sql } from 'drizzle-orm';
import type { ProductSearchFacetsInput } from '@/api/product-search-input';
import { bsrHistogramBuckets, bsrTierKeys } from '@/services/bsr-tiers';
import { lastKeepaMinuteAt } from '@/services/keepa-history-series';
import { products } from './product-schema';
import {
    bsrTierCondition,
    PUBLISHED_RECENT_DAYS,
    productGridPredicates,
    utcDayStart,
} from './product-search-grid';
import {
    batchedImprovementCtes,
    combinedSampleHistoryCtes,
    type SeasonalityWindow,
} from './product-search-history-sql';
import { type ProductScope, samplePercent, scopeSource } from './product-search-scope';

export const IMPROVING_SAMPLE_SIZE = 2_000;
const DAY_MS = 86_400_000;
export const SOLD_BUCKET_FLOORS = [
    0, 100, 200, 300, 400, 500, 600, 700, 800, 900, 1_000, 2_000, 3_000, 4_000, 5_000, 10_000,
    20_000, 50_000,
] as const;

const BSR_BUCKET_THRESHOLDS = bsrHistogramBuckets
    .slice(1)
    .map(bucket => bucket.min + 1)
    .join(',');
const SOLD_BUCKET_THRESHOLDS = SOLD_BUCKET_FLOORS.slice(1).join(',');

export const productFacetStatement = ({
    base,
    exactLimit,
    input,
    now,
    scope,
    seasonality,
}: {
    base: SQL | undefined;
    exactLimit?: number;
    input: ProductSearchFacetsInput;
    now: Date;
    scope: ProductScope;
    seasonality?: SeasonalityWindow;
}) => {
    const grid = productGridPredicates(
        input,
        {
            bsr: sql.identifier('bsr'),
            firstAvailableAt: sql.identifier('first_available'),
            hasNiche: sql.identifier('has_niche'),
        },
        now
    );
    const all = sql`(${grid.tier} and ${grid.published} and ${grid.niche})`;
    const days = facetDays(now);
    const dayStart = days[0].toISOString();
    const dayEnd = new Date(days[days.length - 1].getTime() + DAY_MS).toISOString();
    const yearStart = utcDayStart(now, 364).toISOString();
    const count = (name: string, condition: SQL) =>
        sql`count(*) filter (where ${condition})::int ${sql.identifier(name)}`;
    const current = lastKeepaMinuteAt(now);
    const weekAgo = lastKeepaMinuteAt(new Date(now.getTime() - 7 * DAY_MS));
    const limit = exactLimit === undefined ? sql`` : sql`limit ${exactLimit + 1}`;
    const withinLimit = exactLimit === undefined
        ? sql`true`
        : sql`(select count(*) from matched) <= ${exactLimit}`;
    const active = sql`${all} and ${withinLimit}`;
    const history = {
        all: active,
        current,
        weekAgo,
        improvingSampleSize: IMPROVING_SAMPLE_SIZE,
    };
    const historyCtes = seasonality
        ? combinedSampleHistoryCtes({ ...history, seasonality })
        : batchedImprovementCtes(history);
    const seasonalitySelect = seasonality
        ? sql`, coalesce(
            (select jsonb_agg(jsonb_build_array(minutes, vals) order by product_id)
                from season_series),
            '[]'::jsonb
        ) seasonality_series`
        : sql``;
    const matchedRowsExpr =
        exactLimit === undefined
            ? sql`count(*)::int matched_rows`
            : sql`(select count(*)::int from matched) matched_rows`;
    return sql`
        with matched as materialized (
            select ${products.id} id, ${products.rootCategoryBsr} bsr,
                ${products.keepaMonthlySold} sold, ${products.dateFirstAvailable} first_available,
                ${products.hasNiche} has_niche
            from ${scopeSource(scope)} where ${base ?? sql`true`} ${limit}
        ),
        bsr_counts as (
            select width_bucket(bsr, array[${sql.raw(BSR_BUCKET_THRESHOLDS)}]::int[]) idx,
                count(*)::int cnt
            from matched
            where ${active} and bsr > 0
            group by 1
        ),
        day_counts as (
            select (first_available::date - ${dayStart}::date) idx, count(*)::int cnt
            from matched
            where ${active} and first_available >= ${dayStart}::timestamp
                and first_available < ${dayEnd}::timestamp
            group by 1
        ),
        sold_counts as (
            select width_bucket(sold, array[${sql.raw(SOLD_BUCKET_THRESHOLDS)}]::int[]) idx,
                count(*)::int cnt
            from matched
            where ${active} and sold >= 0
            group by 1
        ),
        ${historyCtes}
        select
            ${count('total', all)},
            ${sql.join(
                bsrTierKeys.map(tier =>
                    count(
                        `tier_${tier}`,
                        sql`${grid.published} and ${grid.niche} and ${bsrTierCondition(sql.identifier('bsr'), tier)}`
                    )
                ),
                sql`, `
            )},
            ${count('published_last60d', sql`${grid.tier} and ${grid.niche} and first_available >= ${dayStart}::timestamp`)},
            ${count('published_last_year', sql`${grid.tier} and ${grid.niche} and first_available >= ${yearStart}::timestamp`)},
            ${count('published_any', sql`${grid.tier} and ${grid.niche}`)},
            ${count('niche_has', sql`${grid.tier} and ${grid.published} and has_niche`)},
            ${count('niche_none', sql`${grid.tier} and ${grid.published} and not has_niche`)},
            coalesce((select jsonb_object_agg(idx, cnt) from bsr_counts), '{}'::jsonb) bsr_buckets,
            coalesce((select jsonb_object_agg(idx, cnt) from day_counts), '{}'::jsonb) day_buckets,
            coalesce((select jsonb_object_agg(idx, cnt) from sold_counts), '{}'::jsonb) sold_buckets,
            round(percentile_cont(0.5) within group (order by bsr)
                filter (where ${all} and bsr >= 1))::int median_bsr,
            round(percentile_cont(0.5) within group (order by sold)
                filter (where ${all} and sold is not null))::int median_sold,
            ${matchedRowsExpr},
            ${scope === 'sample' ? sql`(${samplePercent})` : sql`100::float8`} sample_percent,
            (select improved from improvement) improved,
            (select compared from improvement) compared${seasonalitySelect}
        from matched where ${withinLimit}`;
};

export const facetDays = (now: Date) =>
    Array.from({ length: PUBLISHED_RECENT_DAYS }, (_, index) =>
        utcDayStart(now, PUBLISHED_RECENT_DAYS - 1 - index)
    );
