import type { SQL } from 'drizzle-orm';
import type { ProductSearchFacetsInput } from '@/api/product-search-input';
import { type BsrTier, bsrHistogramBuckets, bsrTierKeys } from '@/services/bsr-tiers';
import { db } from './index';
import { facetDays, productFacetStatement, SOLD_BUCKET_FLOORS } from './product-search-facet-sql';
import { productSearchFilters } from './product-search-filters';
import { PUBLISHED_RECENT_DAYS } from './product-search-grid';
import type { SeasonalityWindow } from './product-search-history-sql';
import { runSearchRead } from './product-search-read';
import {
    chooseProductScope,
    EXACT_SCOPE_ROWS,
    hasGridFilters,
    type ProductScope,
    scopeFilters,
} from './product-search-scope';
import { seasonalityWindow } from './product-search-seasonality';
import { asinPattern } from './product-search-text-filter';

export { IMPROVING_SAMPLE_SIZE } from './product-search-facet-sql';

export type ProductSearchFacets = Awaited<ReturnType<typeof readProductSearchFacets>>;

export const readProductSearchFacets = async (
    input: ProductSearchFacetsInput,
    now = new Date(),
    { exhaustive = false, owner = 'system' }: { exhaustive?: boolean; owner?: string } = {}
) => {
    if (exhaustive) {
        return (await readFacets(input, now, 'all', productSearchFilters(input, now).base))
            .facets;
    }
    const scope = await chooseProductScope(input, now, 'base');
    return (await readBoundedFacets(input, now, owner, scope)).facets;
};

export const readProductSearchFacetsWithSeasonality = (
    input: ProductSearchFacetsInput,
    now: Date,
    owner: string | undefined,
    scope: ProductScope
) => readBoundedFacets(input, now, owner ?? 'system', scope, seasonalityWindow(now));

const readBoundedFacets = async (
    input: ProductSearchFacetsInput,
    now: Date,
    owner: string,
    scope: ProductScope,
    seasonality?: SeasonalityWindow
) => {
    const exactTitle = scope === 'all' && !!input.term && !asinPattern.test(input.term) &&
        !input.facets.length && !input.brands.length;
    const base = exactTitle
        ? productSearchFilters(input, now, 'row', 'array').base
        : scopeFilters(input, now, scope).base;
    const read = await readFacets(input, now, scope, base, { owner, seasonality, exactTitle });
    if (scope === 'all' && read.matchedRows > EXACT_SCOPE_ROWS) {
        const sample = scopeFilters(input, now, 'sample').base;
        // WARNING: A narrower chart may still fit the exact limit even when the sidebar overflows.
        return readFacets(input, now, 'sample', sample, {
            owner,
            seasonality: hasGridFilters(input) ? undefined : seasonality,
        });
    }
    return read;
};

type BucketMap = Record<string, number>;

type FacetRow = Record<string, number | null | BucketMap | [number[], number[]][] | undefined> & {
    bsr_buckets?: BucketMap;
    day_buckets?: BucketMap;
    sold_buckets?: BucketMap;
    median_bsr: number | null;
    median_sold: number | null;
    seasonality_series?: [number[], number[]][];
};

const readFacets = async (
    input: ProductSearchFacetsInput,
    now: Date,
    scope: ProductScope,
    base: SQL | undefined,
    options?: { owner: string; seasonality?: SeasonalityWindow; exactTitle?: boolean }
) => {
    const { owner, seasonality, exactTitle } = options ?? {};
    const exactLimit = options && scope === 'all' ? EXACT_SCOPE_ROWS : undefined;
    const load = async (tx: Pick<typeof db, 'execute'>) =>
        await tx.execute<FacetRow>(
            productFacetStatement({ base, exactLimit, input, now, scope, seasonality })
        );
    const [row] = owner
        ? await runSearchRead(owner, load, exactTitle ? 'exactTitle' : 'aggregate')
        : await load(db);
    return facetResult(row, now);
};

const facetResult = (row: FacetRow | undefined, now: Date) => {
    const percent = Number(row?.sample_percent ?? 100);
    const scale = percent > 0 && percent < 100 ? 100 / percent : 1;
    const scaled = (raw: unknown) => Math.round(Number(raw ?? 0) * scale);
    const value = (name: string) => scaled(row?.[name]);
    const bucket = (map: BucketMap | undefined, index: number) => scaled(map?.[index]);
    const total = value('total');
    const days = facetDays(now);
    const publishedPerDay60d = days.map((day, index) => ({
        day: day.toISOString().slice(0, 10),
        count: bucket(row?.day_buckets, index),
    }));
    const recent = publishedPerDay60d.reduce((sum, day) => sum + day.count, 0);
    const compared = Number(row?.compared ?? 0);
    const facets = {
        total,
        totalIsEstimate: scale !== 1,
        tiers: Object.fromEntries(bsrTierKeys.map(tier => [tier, value(`tier_${tier}`)])) as Record<
            BsrTier,
            number
        >,
        published: {
            last60d: value('published_last60d'),
            lastYear: value('published_last_year'),
            any: value('published_any'),
        },
        niche: { has: value('niche_has'), none: value('niche_none') },
        bsrHistogram: bsrHistogramBuckets.map((entry, index) => ({
            bucketMax: entry.bucketMax,
            count: bucket(row?.bsr_buckets, index),
            tier: entry.tier,
        })),
        medianBsr: row?.median_bsr ?? null,
        improving7dShare: total && compared ? Number(row?.improved ?? 0) / compared : null,
        medianSoldPerMonth: row?.median_sold ?? null,
        soldHistogram: SOLD_BUCKET_FLOORS.map((min, index) => ({
            min,
            max: SOLD_BUCKET_FLOORS[index + 1] ?? null,
            count: bucket(row?.sold_buckets, index),
        })),
        publishedPerDay60d,
        publishedPerDayAvg: total ? recent / PUBLISHED_RECENT_DAYS : null,
    };
    return {
        facets,
        matchedRows: Number(row?.matched_rows ?? 0),
        seasonalitySeries: row?.seasonality_series?.map(([keepaMinutes, values]) => ({
            keepaMinutes,
            values,
        })),
    };
};
