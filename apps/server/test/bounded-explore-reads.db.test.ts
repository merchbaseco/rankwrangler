import { beforeEach, describe, expect, it } from 'bun:test';
import { sql } from 'drizzle-orm';
import { productSearchFacetsInput, productSearchInput } from '@/api/product-search-input';
import { db } from '@/db/index';
import { searchStoredProducts } from '@/db/product-search';
import { productFacetStatement } from '@/db/product-search-facet-sql';
import {
    defaultFacetsInput,
    refreshProductSearchFacetSnapshot,
} from '@/db/product-search-facet-snapshot';
import {
    readProductSearchFacets,
    readProductSearchFacetsWithSeasonality,
} from '@/db/product-search-facets';
import { productSearchFilters } from '@/db/product-search-filters';
import { scopeFilters } from '@/db/product-search-scope';
import { readSampledBsrSeries } from '@/db/product-search-seasonality';
import { InvalidProductSearchCursorError } from '@/db/product-search-sort';
import {
    catalogQueries,
    keywordProducts,
    officialBrands,
    productHistorySeries,
    products,
} from '@/db/schema';
import { readCachedProductSearchFacets } from '@/services/dashboard-aggregates';
import { dateToKeepaMinute } from '@/services/keepa-history-series';
import { bucketSeasonality, seasonalityStart } from '@/services/search-seasonality';

const market = 'ATVPDKIKX0DER';
const NOW = new Date('2026-10-25T12:00:00Z');
const DAY = 86_400_000;

describe.skipIf(process.env.RUN_CATALOG_DB_TESTS !== 'true')('bounded Explore reads', () => {
    beforeEach(async () => {
        await db.execute(
            sql`truncate products, official_brands, catalog_queries, product_facet_values cascade`
        );
        await db.execute(sql`delete from product_search_facet_snapshot`);
    });

    it('matches a term on titles per row exactly as the index lookup does', async () => {
        const title = await insertProduct('B0TEXT0001', { title: 'Fishing grandpa shirt' });
        await insertProduct('B0TEXT0002', { title: 'Golf shirt', bullet1: 'for fishing fans' });
        await insertProduct('B0TEXT0003', { title: 'Unrelated', brand: 'Fishing Co' });
        const member = await insertProduct('B0TEXT0004', { title: 'Nothing textual' });
        await insertProduct('B0TEXT0005', { title: 'Plain shirt' });
        await insertProduct('B0TEXT0006', { title: null });
        await insertProduct('B0TEXT0007', { title: 'Scamping Sweatshirt 3D 007' });
        await insertProduct('B0TEXT0008', { title: "Café naïve T-Shirt don't foo_bar rock & roll" });
        await insertProduct('B0TEXT0009', { title: '<img alt=" blue shirt design ">' });
        await insertProduct('B0TEXT0010', { title: '1e5shirt shirt.example.com' });
        await insertProduct('B0TEXT0011', { title: 'Vintage-Style, Retro (T-Shirt)!' });
        await insertProduct('B0TEXT0012', { title: 'T-Shirts & Sweatshirts 1e+5shirt 1e-5shirt' });
        await insertProduct('B0TEXT0013', { title: '~shirt' });
        await insertProduct('B0TEXT0014', { title: `King ${'a '.repeat(1050)}shirt` });
        const [query] = await db
            .insert(catalogQueries)
            .values({ source: 'keepa', marketplaceId: market, normalizedTerm: 'fishing', displayTerm: 'fishing' })
            .returning({ id: catalogQueries.id });
        await db.insert(keywordProducts).values({
            queryId: query.id, productId: member, firstObservedAt: NOW, lastObservedAt: NOW,
        });
        const ids = async (input: object, form: 'lookup' | 'row' | 'sample') =>
            db.execute<{ id: string }>(sql`select id from products
                where ${productSearchFilters(productSearchFacetsInput.parse(input), NOW, form).where}
                order by id`);
        for (const input of [
            ...[
                'fishing', 'shirt', 'vintage', 'ViNTAGE shirt', 'king', 'camping', 'Fishing shirt',
                '3d 007', 'B0TEXT0006', 'café', 't-shirt', "don't", 'foo_bar', 'rock & roll',
            ].map(term => ({ term })),
            { term: 'B0TEXT0005' },
            { term: 'fishing', excludeWords: ['grandpa'] },
            { excludeWords: ['shirt'] },
        ]) {
            const expected = await ids(input, 'lookup');
            expect(await ids(input, 'row')).toEqual(expected);
            expect(await ids(input, 'sample')).toEqual(expected);
        }
        expect(await ids({ term: 'fishing' }, 'lookup')).toEqual([{ id: title }]);
    });

    it('matches official_brands array exclusion with anti-join across null, whitespace, Unicode and marketplaces', async () => {
        await insertProduct('B0BRND0001', { brand: 'Official Brand' });
        await insertProduct('B0BRND0002', { brand: '  Official   Brand  ' });
        await insertProduct('B0BRND0003', { brand: 'Official\tBrand' });
        await insertProduct('B0BRND0004', { brand: 'Official\nBrand' });
        await insertProduct('B0BRND0005', { brand: 'Café Brand' });
        await insertProduct('B0BRND0006', { brand: null });
        await insertProduct('B0BRND0007', { brand: 'Independent Studio' });
        await insertProduct('B0BRND0008', { brand: 'UK Official' });

        const parsed = productSearchFacetsInput.parse({ term: 'shirt' });
        const run = (officialBrandFilter: 'antiJoin' | 'array') =>
            db.execute<{ asin: string }>(sql`select asin from products
                where ${productSearchFilters(parsed, NOW, 'row', officialBrandFilter).where}
                order by asin`);

        expect(await run('array')).toEqual(await run('antiJoin'));

        await db.insert(officialBrands).values([
            {
                marketplaceId: market,
                normalizedBrand: 'official brand',
                displayBrand: 'Official Brand',
                evidenceUrl: 'https://example.com/official',
                verifiedAt: NOW,
            },
            {
                marketplaceId: market,
                normalizedBrand: 'café brand',
                displayBrand: 'Café Brand',
                evidenceUrl: 'https://example.com/cafe',
                verifiedAt: NOW,
            },
            {
                marketplaceId: 'A1F83G8C2ARO7P',
                normalizedBrand: 'uk official',
                displayBrand: 'UK Official',
                evidenceUrl: 'https://example.com/uk',
                verifiedAt: NOW,
            },
        ]);

        const expected = await run('antiJoin');
        const actual = await run('array');
        expect(actual).toEqual(expected);
        expect(actual.map(row => row.asin)).toEqual(['B0BRND0006', 'B0BRND0007', 'B0BRND0008']);
    });

    it('counts each design once at week end across main category changes and missing ranks', async () => {
        const productId = await insertProduct('B0RANK0001');
        const other = await insertProduct('B0RANK0002');
        const week = 7 * 1440;
        const start = dateToKeepaMinute(seasonalityStart(NOW));
        const history = (categoryId: number, offsets: number[], values: number[]) => ({
            productId,
            categoryId,
            source: 'keepa',
            metric: 'bsr_main',
            keepaMinutes: offsets.map(offset => start + offset),
            keepaValues: values,
        });
        await db
            .insert(productHistorySeries)
            .values([
                history(77, [-week, week - 1, 3 * week], [5, 10, -1]),
                history(88, [week, 4 * week, 52 * week], [20, 30, 999]),
                history(-1, [week], [999]),
                { ...history(-1, [-2 * week], [1]), productId: other },
                { ...history(99, [week + 1], [999]), metric: 'bsr_category' },
            ]);
        const series = await readSampledBsrSeries(defaultFacetsInput, NOW, 'test');
        const chart = bucketSeasonality(series, rank => rank, NOW);
        expect(chart?.sampled).toBe(2);
        expect(chart?.weeks.slice(0, 5).map(w => [w.sales, w.designs])).toEqual([
            [11, 2],
            [21, 2],
            [21, 2],
            [1, 1],
            [31, 2],
        ]);
        expect(chart?.weeks.at(-1)?.sales).toBe(31);
    });

    it('matches full history for all 52 weeks even when the last 256 points cover only days', async () => {
        const productId = await insertProduct('B0DENSE001');
        const start = dateToKeepaMinute(seasonalityStart(NOW));
        const keepaMinutes = Array.from({ length: 9000 }, (_, i) => start + (i - 100) * 60);
        const values = keepaMinutes.map((_, i) => i + 1);
        await db.insert(productHistorySeries).values({
            productId,
            source: 'keepa',
            metric: 'bsr_main',
            categoryId: 77,
            keepaMinutes,
            keepaValues: values,
        });
        const series = await readSampledBsrSeries(defaultFacetsInput, NOW, 'test');
        expect(series).toHaveLength(1);
        expect(series[0].keepaMinutes.length).toBeLessThanOrEqual(52);
        expect(bucketSeasonality(series, rank => rank, NOW)).toEqual(
            bucketSeasonality([{ keepaMinutes, values }], rank => rank, NOW)
        );
    });

    it('computes identical counts and seasonality in the combined single-pass aggregate query', async () => {
        const rising = await insertProduct('B0COMB0001', { rootCategoryBsr: 5_000 });
        const falling = await insertProduct('B0COMB0002', { rootCategoryBsr: 80_000 });
        const fresh = await insertProduct('B0COMB0003', { rootCategoryBsr: 120_000 });
        const week = 7 * 1440;
        const start = dateToKeepaMinute(seasonalityStart(NOW));
        const end = start + 52 * week;
        await db.insert(productHistorySeries).values([
            {
                productId: rising,
                source: 'keepa',
                metric: 'bsr_main',
                categoryId: 77,
                keepaMinutes: [start - week, start + week, end - 10 * 1440, end + 60],
                keepaValues: [50_000, 30_000, 20_000, 5_000],
            },
            {
                productId: rising,
                source: 'keepa',
                metric: 'bsr_main',
                categoryId: 88,
                keepaMinutes: [start + week],
                keepaValues: [15_000],
            },
            {
                productId: falling,
                source: 'keepa',
                metric: 'bsr_main',
                categoryId: -1,
                keepaMinutes: [end - 9 * 1440, end - 2 * 1440],
                keepaValues: [20_000, 80_000],
            },
            {
                productId: fresh,
                source: 'keepa',
                metric: 'bsr_main',
                categoryId: -1,
                keepaMinutes: [end - 3 * 1440],
                keepaValues: [120_000],
            },
        ]);
        const input = productSearchFacetsInput.parse({ term: 'shirt' });
        const read = (filters: typeof input) => readProductSearchFacetsWithSeasonality(filters, NOW, 'test', 'all');
        const combined = await read(input);
        expect(combined.facets.improving7dShare).toBe(0.5);
        expect(combined.seasonalitySeries).toHaveLength(3);
        for (const filters of [input, productSearchFacetsInput.parse({ term: 'shirt', tiers: ['elite'] })]) {
            const result = await read(filters);
            expect(result.facets).toEqual(await readProductSearchFacets(filters, NOW, { exhaustive: true }));
            expect(result.seasonalitySeries).toEqual(await readSampledBsrSeries(filters, NOW, 'test'));
            expect(result.facets.published.any).toBe(filters === input ? 3 : 1);
            expect(result.facets.tiers).toEqual(combined.facets.tiers);
        }
    });

    it('serves the default facets from the snapshot and bounds deep pages', async () => {
        for (let index = 0; index < 12; index += 1) {
            await insertProduct(`B0FACET${String(index).padStart(3, '0')}`, {
                rootCategoryBsr: 1_000 + index * 40_000,
                keepaMonthlySold: index * 100,
                dateFirstAvailable: new Date(NOW.getTime() - index * 9 * DAY),
            });
        }
        const exhaustive = await readProductSearchFacets(defaultFacetsInput, NOW, {
            exhaustive: true,
        });
        expect(await readProductSearchFacets(defaultFacetsInput, NOW)).toEqual(exhaustive);
        await refreshProductSearchFacetSnapshot(NOW);
        expect(await readCachedProductSearchFacets(defaultFacetsInput)).toEqual(exhaustive);
        expect(exhaustive).toMatchObject({ total: 12, totalIsEstimate: false });
        for (const input of [
            defaultFacetsInput,
            productSearchFacetsInput.parse({ term: 'shirt' }),
        ]) {
            const read = (scope: 'all' | 'sample') =>
                db.execute(
                    productFacetStatement({
                        base: scopeFilters(input, NOW, scope).base,
                        input,
                        now: NOW,
                        scope,
                    })
                );
            expect(await read('sample')).toEqual(await read('all'));
        }

        await expect(
            searchStoredProducts({
                ...productSearchInput.parse({ sort: 'salesRankAsc' }),
                page: 202,
                pageSize: 50,
            })
        ).rejects.toBeInstanceOf(InvalidProductSearchCursorError);
    });
});

const insertProduct = async (asin: string, extra: Partial<typeof products.$inferInsert> = {}) => {
    const [row] = await db
        .insert(products)
        .values({
            marketplaceId: market,
            asin,
            title: 'Shirt',
            brand: 'Independent Studio',
            isMerchListing: true,
            rootCategoryBsr: 5_000,
            ...extra,
        })
        .returning({ id: products.id });
    return row.id;
};
