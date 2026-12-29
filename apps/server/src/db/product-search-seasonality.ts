import { sql } from 'drizzle-orm';
import type { ProductSearchFacetsInput } from '@/api/product-search-input';
import { dateToKeepaMinute } from '@/services/keepa-history-series';
import { readSalesCurve } from '@/services/sales-curve';
import { curveMedianSales } from '@/services/sales-curve-fit';
import {
    bucketSeasonality,
    SEASONALITY_WEEKS,
    seasonalityStart,
} from '@/services/search-seasonality';
import { products } from './product-schema';
import { batchedSeasonalityQuery, type SeasonalityWindow } from './product-search-history-sql';
import { runSearchRead } from './product-search-read';
import { chooseProductScope, EXACT_SCOPE_ROWS, scopeFilters, scopeSource } from './product-search-scope';

export const SEASONALITY_SAMPLE_SIZE = 1_000;
const WEEK_MINUTES = 7 * 1440;
const WEEKS_PER_MONTH = 365.25 / 12 / 7;

export const seasonalityWindow = (now: Date): SeasonalityWindow => {
    const start = dateToKeepaMinute(seasonalityStart(now));
    return {
        start,
        end: start + SEASONALITY_WEEKS * WEEK_MINUTES,
        weekMinutes: WEEK_MINUTES,
        sampleSize: SEASONALITY_SAMPLE_SIZE,
    };
};

export const readProductSearchSeasonality = async (
    input: ProductSearchFacetsInput,
    now = new Date(),
    owner = 'system',
    readSeries = readSampledBsrSeries
) => {
    const { curve } = await readSalesCurve();
    if (!curve) return null;
    const series = await readSeries(input, now, owner);
    return bucketSeasonality(series, bsr => curveMedianSales(curve, bsr) / WEEKS_PER_MONTH, now);
};

export const readSampledBsrSeries = async (
    input: ProductSearchFacetsInput,
    now: Date,
    owner: string
) => {
    const scope = await chooseProductScope(input, now, 'where');
    const sample = sql`select ${products.id} id from ${scopeSource('sample')}
        where ${scopeFilters(input, now, 'sample').where}`;
    const matchedQuery = scope === 'sample' ? sample : sql`
        with candidates as materialized (
            select ${products.id} id from ${products}
            where ${scopeFilters(input, now, 'all').where}
            limit ${EXACT_SCOPE_ROWS + 1}
        )
        select id from candidates where (select count(*) from candidates) <= ${EXACT_SCOPE_ROWS}
        union all
        ${sample} and (select count(*) from candidates) > ${EXACT_SCOPE_ROWS}`;
    const rows = await runSearchRead(
        owner,
        async tx =>
            await tx.execute<{ minutes: number[]; vals: number[] }>(
                batchedSeasonalityQuery({ matchedQuery, seasonality: seasonalityWindow(now) })
            ),
        'aggregate'
    );
    return rows.map(row => ({ keepaMinutes: row.minutes, values: row.vals }));
};
