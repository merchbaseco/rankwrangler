import { sql } from 'drizzle-orm';
import type { ProductSearchFacetsInput } from '@/api/product-search-input';
import { keepaHistoryMetricColumns } from '@/services/keepa-history-metrics';
import { dateToKeepaMinute } from '@/services/keepa-history-series';
import { readSalesCurve } from '@/services/sales-curve';
import { curveMedianSales } from '@/services/sales-curve-fit';
import {
    bucketSeasonality,
    SEASONALITY_WEEKS,
    seasonalityStart,
} from '@/services/search-seasonality';
import { runSearchRead } from './product-search-read';
import { products } from './product-schema';
import { chooseProductScope, scopeFilters, scopeLimit, scopeSource } from './product-search-scope';

export const SEASONALITY_SAMPLE_SIZE = 1_000;
const WEEK_MINUTES = 7 * 1440;
const WEEKS_PER_MONTH = 365.25 / 12 / 7;

export const readProductSearchSeasonality = async (
    input: ProductSearchFacetsInput,
    now = new Date(),
    owner = 'system'
) => {
    const { curve } = await readSalesCurve();
    if (!curve) return null;
    const series = await readSampledBsrSeries(input, now, owner);
    return bucketSeasonality(series, bsr => curveMedianSales(curve, bsr) / WEEKS_PER_MONTH, now);
};

export const readSampledBsrSeries = async (
    input: ProductSearchFacetsInput,
    now: Date,
    owner: string
) => {
    const scope = await chooseProductScope(input, now, 'where');
    const { where } = scopeFilters(input, now, scope);
    const start = dateToKeepaMinute(seasonalityStart(now));
    const end = start + SEASONALITY_WEEKS * WEEK_MINUTES;
    const rows = await runSearchRead(
        owner,
        async tx =>
            await tx.execute<{ minutes: number[]; vals: number[] }>(sql`
        select history.minutes, history.vals
        from (
            select id from (
                select ${products.id} id from ${scopeSource(scope)}
                where ${where ?? sql`true`} ${scopeLimit(scope)}
            ) matched
            order by id limit ${SEASONALITY_SAMPLE_SIZE}
        ) sample
        cross join lateral (
            select array_agg(m order by m) minutes, array_agg(v order by m) vals
            from (
                select distinct on (week) greatest(0, (h.m - ${start}) / ${WEEK_MINUTES}) as week, h.m, h.v
                from product_history_series s
                cross join lateral unnest(s.keepa_minutes, s.keepa_values) h(m, v)
                where s.product_id = sample.id and s.source = 'keepa'
                    and s.metric = ${keepaHistoryMetricColumns.bsrMain} and h.m < ${end}
                order by week, h.m desc, s.category_id desc
            ) weekly
            having count(*) > 0
        ) history`),
        'aggregate'
    );
    return rows.map(row => ({ keepaMinutes: row.minutes, values: row.vals }));
};
