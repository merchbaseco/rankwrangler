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
    combinedSampleHistoryCtes,
    improvementHistoryLateral,
    type SeasonalityWindow,
} from './product-search-history-sql';
import { type ProductScope, samplePercent, scopeSource } from './product-search-scope';

export const IMPROVING_SAMPLE_SIZE = 2_000;
const DAY_MS = 86_400_000;
export const SOLD_BUCKET_FLOORS = [
    0, 100, 200, 300, 400, 500, 600, 700, 800, 900, 1_000, 2_000, 3_000, 4_000, 5_000, 10_000,
    20_000, 50_000,
] as const;

export const productFacetStatement = ({
    base,
    input,
    limit,
    now,
    scope,
    seasonality,
}: {
    base: SQL | undefined;
    input: ProductSearchFacetsInput;
    limit: SQL;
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
    const yearStart = utcDayStart(now, 364).toISOString();
    const count = (name: string, condition: SQL) =>
        sql`count(*) filter (where ${condition})::int ${sql.identifier(name)}`;
    const current = lastKeepaMinuteAt(now);
    const weekAgo = lastKeepaMinuteAt(new Date(now.getTime() - 7 * DAY_MS));
    const historyCtes = seasonality
        ? combinedSampleHistoryCtes({
              all,
              current,
              weekAgo,
              improvingSampleSize: IMPROVING_SAMPLE_SIZE,
              seasonality,
          })
        : sql`improvement as (${improvementShare(all, current, weekAgo)})`;
    const seasonalitySelect = seasonality
        ? sql`, coalesce(
            (select jsonb_agg(jsonb_build_array(minutes, vals))
                from season_head where minutes is not null),
            '[]'::jsonb
        ) seasonality_series`
        : sql``;
    return sql`
        with matched as materialized (
            select ${products.id} id, ${products.rootCategoryBsr} bsr,
                ${products.keepaMonthlySold} sold, ${products.dateFirstAvailable} first_available,
                ${products.hasNiche} has_niche
            from ${scopeSource(scope)} where ${base ?? sql`true`} ${limit}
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
            ${count('published_last60d', sql`${grid.tier} and ${grid.niche} and first_available >= ${days[0].toISOString()}::timestamp`)},
            ${count('published_last_year', sql`${grid.tier} and ${grid.niche} and first_available >= ${yearStart}::timestamp`)},
            ${count('published_any', sql`${grid.tier} and ${grid.niche}`)},
            ${count('niche_has', sql`${grid.tier} and ${grid.published} and has_niche`)},
            ${count('niche_none', sql`${grid.tier} and ${grid.published} and not has_niche`)},
            ${sql.join(
                bsrHistogramBuckets.map((bucket, index) =>
                    count(
                        `bucket_${index}`,
                        sql`${all} and bsr > ${sql.raw(String(bucket.min))}${
                            bucket.open
                                ? sql``
                                : sql` and bsr <= ${sql.raw(String(bucket.bucketMax))}`
                        }`
                    )
                ),
                sql`, `
            )},
            ${sql.join(
                days.map((day, index) =>
                    count(
                        `day_${index}`,
                        sql`${all} and first_available >= ${day.toISOString()}::timestamp
                            and first_available < ${day.toISOString()}::timestamp + interval '1 day'`
                    )
                ),
                sql`, `
            )},
            ${sql.join(
                SOLD_BUCKET_FLOORS.map((floor, index) => {
                    const next = SOLD_BUCKET_FLOORS[index + 1];
                    return count(
                        `sold_${index}`,
                        sql`${all} and sold >= ${sql.raw(String(floor))}${
                            next === undefined ? sql`` : sql` and sold < ${sql.raw(String(next))}`
                        }`
                    );
                }),
                sql`, `
            )},
            round(percentile_cont(0.5) within group (order by bsr)
                filter (where ${all} and bsr >= 1))::int median_bsr,
            round(percentile_cont(0.5) within group (order by sold)
                filter (where ${all} and sold is not null))::int median_sold,
            count(*)::int matched_rows,
            ${scope === 'sample' ? sql`(${samplePercent})` : sql`100::float8`} sample_percent,
            (select improved from improvement) improved,
            (select compared from improvement) compared${seasonalitySelect}
        from matched`;
};

export const facetDays = (now: Date) =>
    Array.from({ length: PUBLISHED_RECENT_DAYS }, (_, index) =>
        utcDayStart(now, PUBLISHED_RECENT_DAYS - 1 - index)
    );

const improvementShare = (all: SQL, current: number, weekAgo: number) => sql`
    select count(*) filter (where history.current_value < history.previous_value)::int improved,
        count(*)::int compared
    from (
        select id from matched where ${all} order by id limit ${IMPROVING_SAMPLE_SIZE}
    ) sample
    cross join lateral (${improvementHistoryLateral(sql`sample.id`, current, weekAgo)}) history
    where history.current_value >= 0 and history.previous_value >= 0`;
