import { sql } from 'drizzle-orm';
import type { ProductSearchFacetsInput } from '@/api/product-search-input';
import {
    KEEPA_MAIN_CATEGORY_ID,
    keepaHistoryMetricColumns,
} from '@/services/keepa-history-metrics';
import { dateToKeepaMinute, lastKeepaMinuteAt } from '@/services/keepa-history-series';
import { readSalesCurve } from '@/services/sales-curve';
import { curveMedianSales } from '@/services/sales-curve-fit';
import { bucketSeasonality, seasonalityStart } from '@/services/search-seasonality';
import { runSearchRead } from './product-search-read';
import { products } from './product-schema';
import { chooseProductScope, scopeFilters, scopeLimit, scopeSource } from './product-search-scope';

export const SEASONALITY_SAMPLE_SIZE = 1_000;
// WARNING: Keepa minute 0 is a UTC midnight (2011-01-01), so minutes / 1440 gives UTC days
const DAY_MINUTES = 1_440;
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

const readSampledBsrSeries = async (input: ProductSearchFacetsInput, now: Date, owner: string) => {
    const scope = await chooseProductScope(input, now, 'where');
    const { where } = scopeFilters(input, now, scope);
    const start = dateToKeepaMinute(seasonalityStart(now));
    const end = lastKeepaMinuteAt(now);
    const day = sql.raw(String(DAY_MINUTES));
    const rows = await runSearchRead(
        owner,
        async tx =>
            await tx.execute<{ minutes: number[]; vals: number[] }>(sql`
        select array_agg(h.m order by h.ord) minutes, array_agg(h.v order by h.ord) vals
        from (
            select id from (
                select ${products.id} id from ${scopeSource(scope)}
                where ${where ?? sql`true`} ${scopeLimit(scope)}
            ) matched
            order by id limit ${SEASONALITY_SAMPLE_SIZE}
        ) sample
        join product_history_series s on s.product_id = sample.id and s.source = 'keepa'
            and s.metric = ${keepaHistoryMetricColumns.bsrMain}
            and s.category_id = ${KEEPA_MAIN_CATEGORY_ID}
        cross join lateral (
            select h.m, h.v, h.ord, lead(h.m) over (order by h.ord) next_m
            from unnest(s.keepa_minutes, s.keepa_values) with ordinality h(m, v, ord)
        ) h
        where h.m <= ${end}
            and (h.next_m is null or (h.next_m > ${start} and h.next_m / ${day} > h.m / ${day}))
        group by s.product_id`),
        'aggregate'
    );
    return rows.map(row => ({ keepaMinutes: row.minutes, values: row.vals }));
};
