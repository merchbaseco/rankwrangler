import { beforeEach, describe, expect, it } from 'bun:test';
import { sql } from 'drizzle-orm';
import { productSearchInput } from '@/api/product-search-input';
import { db } from '@/db/index';
import { searchStoredProducts } from '@/db/product-search';
import { MERCH_ROOT_CATEGORY_ID } from '@/db/sales-curve-observations';
import {
    catalogQueries,
    catalogSearchResults,
    catalogSearchRuns,
    operations,
    products,
} from '@/db/schema';

const market = 'ATVPDKIKX0DER';
const search = (input: Parameters<typeof productSearchInput.parse>[0]) =>
    searchStoredProducts(productSearchInput.parse(input));

describe.skipIf(process.env.RUN_CATALOG_DB_TESTS !== 'true')(
    'stored Product search ranking',
    () => {
        beforeEach(async () => {
            if (
                process.env.RANKWRANGLER_DATABASE_HOST !== '127.0.0.1' ||
                !['rankwrangler_search_test', 'rankwrangler_catalog_test'].includes(
                    process.env.RANKWRANGLER_DATABASE_NAME ?? ''
                )
            ) {
                throw new Error('Product search tests require the private loopback test database.');
            }
            await db.execute(
                sql`truncate products, official_brands, catalog_queries, operations, product_facet_values cascade`
            );
        });

        it('orders relevance by the newest head run position, then title match, paging by cursor', async () => {
            const placedThird = await insertProduct('B000000001', {
                title: 'Bruh thanksgiving tee',
            });
            const unplaced = await insertProduct('B000000002', {
                title: 'Bruh thanksgiving bruh thanksgiving shirt',
            });
            const placedFirst = await insertProduct('B000000003', { title: 'Thanksgiving bruh' });
            await insertHeadRun('bruh thanksgiving', [[unplaced.id, 1]], new Date('2026-01-01'));
            await insertHeadRun('bruh thanksgiving', [
                [placedFirst.id, 1],
                [placedThird.id, 3],
            ]);

            const items: Array<{ asin: string; keywordPosition: number | null }> = [];
            let cursor: string | null = null;
            do {
                const page = await search({
                    term: 'bruh thanksgiving',
                    sort: 'relevance',
                    limit: 1,
                    cursor,
                });
                items.push(
                    ...page.items.map(({ asin, keywordPosition }) => ({ asin, keywordPosition }))
                );
                cursor = page.nextCursor;
            } while (cursor);

            expect(items).toEqual([
                { asin: 'B000000003', keywordPosition: 1 },
                { asin: 'B000000001', keywordPosition: 3 },
                { asin: 'B000000002', keywordPosition: null },
            ]);
        });

        it('ranks estimated monthly sales above sparse badges and pages without gaps or repeats', async () => {
            const curve = {
                knots: [30_000, 300_000],
                logSalesAtKnots: [Math.log(1_000), Math.log(100)],
                headSlope: -1,
                tailSlope: -1,
            } as const;
            await insertProduct('B0STRONG01', { rootCategoryBsr: 3_000 });
            await insertProduct('B0AVERAGE1', {
                rootCategoryBsr: 60_000,
                keepaBsrAverage30: 900_000,
            });
            await insertProduct('B0AVERAGE2', {
                rootCategoryBsr: 60_000,
                keepaBsrAverage30: 900_000,
            });
            await insertProduct('B0PHONECAS', {
                rootCategoryBsr: 1_000,
                rootCategoryId: 2_335_752_011,
            });
            await insertProduct('B0BADGE200', { rootCategoryBsr: null, keepaMonthlySold: 200 });
            await insertProduct('B0BADGE100', { rootCategoryBsr: 600_000, keepaMonthlySold: 100 });
            await insertProduct('B0BADGE050', { rootCategoryBsr: 1_000_000, keepaMonthlySold: 50 });
            await insertProduct('B0NOTHING1', { rootCategoryBsr: null });

            const items: Array<{ asin: string; estimatedMonthlySales: number | null }> = [];
            let cursor: string | null = null;
            do {
                const page = await searchStoredProducts(
                    productSearchInput.parse({ term: 'fishing', limit: 2, cursor }),
                    { curve }
                );
                items.push(
                    ...page.items.map(({ asin, estimatedMonthlySales }) => ({
                        asin,
                        estimatedMonthlySales,
                    }))
                );
                cursor = page.nextCursor;
            } while (cursor);

            expect(items[0]).toEqual({ asin: 'B0STRONG01', estimatedMonthlySales: 10_000 });
            expect(new Set(items.slice(1, 3).map(item => item.asin))).toEqual(
                new Set(['B0AVERAGE1', 'B0AVERAGE2'])
            );
            expect(items.slice(1, 3).map(item => item.estimatedMonthlySales)).toEqual([500, 500]);
            expect(items.slice(3, 6)).toEqual([
                { asin: 'B0BADGE200', estimatedMonthlySales: null },
                { asin: 'B0BADGE100', estimatedMonthlySales: 50 },
                { asin: 'B0BADGE050', estimatedMonthlySales: 30 },
            ]);
            expect(new Set(items.slice(6).map(item => item.asin))).toEqual(
                new Set(['B0PHONECAS', 'B0NOTHING1'])
            );
            expect(items.slice(6).map(item => item.estimatedMonthlySales)).toEqual([null, null]);
        });

        it('includes missing ranks, average ranks and ties across sales index boundaries', async () => {
            const curve = {
                knots: [30_000, 300_000],
                logSalesAtKnots: [Math.log(1000), Math.log(100)],
                headSlope: -1,
                tailSlope: -1,
            } as const;
            await insertProduct('B0CAMP0001', { rootCategoryBsr: 48_000 });
            await insertProduct('B0CAMP0002', { rootCategoryBsr: null, keepaBsrAverage30: 10_000 });
            await insertProduct('B0CAMP0003', { rootCategoryBsr: null, keepaMonthlySold: 2000 });
            await insertProduct('B0CAMP0004', {
                rootCategoryBsr: 1_200_000,
                keepaMonthlySold: 200,
            });
            await insertProduct('B0CAMP0005', { rootCategoryBsr: 999_999 });
            await insertProduct('B0CAMP0006', { rootCategoryBsr: 1_000_000 });
            await insertProduct('B0CAMP0007', { rootCategoryBsr: null });
            await insertProduct('B0CAMP0008', { rootCategoryBsr: 999_998 });
            await insertProduct('B0CAMP0009', { rootCategoryBsr: 99_999 });
            await insertProduct('B0CAMP0010', { rootCategoryBsr: 100_000 });
            await insertProduct('B0CAMP0011', { rootCategoryBsr: 100_000, keepaMonthlySold: 1000 });
            for (const sort of ['estimatedMonthlySalesDesc', 'salesRankAsc'] as const) {
                const all = await searchStoredProducts(productSearchInput.parse({ sort }), {
                    curve,
                });
                const asins: string[] = [];
                let cursor: string | null = null;
                do {
                    const result = await searchStoredProducts(
                        productSearchInput.parse({ term: 'fishing', sort, cursor, limit: 1 }),
                        { curve }
                    );
                    asins.push(...result.items.map(item => item.asin));
                    cursor = result.nextCursor;
                } while (cursor);
                expect(asins).toEqual(all.items.map(item => item.asin));
            }
        });

        it('falls back to the badge when no curve is fitted', async () => {
            await insertProduct('B000000001', { rootCategoryBsr: 10, keepaMonthlySold: null });
            await insertProduct('B000000002', { rootCategoryBsr: 900_000, keepaMonthlySold: 50 });

            const page = await searchStoredProducts(productSearchInput.parse({}), { curve: null });

            expect(
                page.items.map(({ asin, estimatedMonthlySales }) => [asin, estimatedMonthlySales])
            ).toEqual([
                ['B000000002', null],
                ['B000000001', null],
            ]);
        });

        it('matches unfiltered salesRankAsc ordering across offset pages, band boundaries and tier filters', async () => {
            await insertProduct('B0BAND0001', { rootCategoryBsr: 10_000 });
            await insertProduct('B0BAND0002', { rootCategoryBsr: 49_999 });
            await insertProduct('B0BAND0003', { rootCategoryBsr: 50_000 });
            await insertProduct('B0BAND0004', { rootCategoryBsr: 50_000 });
            await insertProduct('B0BAND0005', { rootCategoryBsr: 999_999 });
            await insertProduct('B0BAND0006', { rootCategoryBsr: 1_000_000 });
            await insertProduct('B0BAND0007', { rootCategoryBsr: null });
            await insertProduct('B0BAND0008', { rootCategoryBsr: 5_000, title: 'Unrelated tee' });
            await insertProduct('B0BAND0009', { rootCategoryBsr: 99_999 });
            await insertProduct('B0BAND0010', { rootCategoryBsr: 100_000 });
            await insertProduct('B0BAND0011', {
                rootCategoryBsr: null,
                keepaBsrAverage30: 10,
                keepaMonthlySold: 999,
            });

            const reference = await searchStoredProducts(
                productSearchInput.parse({ sort: 'salesRankAsc', limit: 20 })
            );
            const expected = reference.items
                .filter(item => item.asin !== 'B0BAND0008')
                .map(item => item.asin);

            const paged: string[] = [];
            for (let pageNumber = 1; pageNumber <= 5; pageNumber += 1) {
                const slice = await searchStoredProducts({
                    ...productSearchInput.parse({ term: 'fishing', sort: 'salesRankAsc' }),
                    page: pageNumber,
                    pageSize: 2,
                });
                paged.push(...slice.items.map(item => item.asin));
                expect(Boolean(slice.nextCursor)).toBe(pageNumber < 5);
            }
            expect(paged).toEqual(expected);

            const hot = await searchStoredProducts({
                ...productSearchInput.parse({ term: 'fishing', sort: 'salesRankAsc' }),
                tiers: ['hot'],
                page: 1,
                pageSize: 10,
            });
            expect(hot.items.map(item => item.asin)).toEqual(
                expected.filter(asin =>
                    ['B0BAND0002', 'B0BAND0003', 'B0BAND0004', 'B0BAND0009', 'B0BAND0010'].includes(
                        asin
                    )
                )
            );
        });
    }
);

const insertProduct = async (asin: string, extra: Partial<typeof products.$inferInsert> = {}) => {
    const [product] = await db
        .insert(products)
        .values({
            marketplaceId: market,
            asin,
            title: 'Fishing shirt',
            isMerchListing: true,
            rootCategoryId: MERCH_ROOT_CATEGORY_ID,
            rootCategoryBsr: 100,
            ...extra,
        })
        .returning();
    return product;
};

const insertHeadRun = async (
    term: string,
    positions: ReadonlyArray<readonly [string, number]>,
    createdAt = new Date()
) => {
    const [query] = await db
        .insert(catalogQueries)
        .values({ source: 'keepa', marketplaceId: market, normalizedTerm: term, displayTerm: term })
        .onConflictDoUpdate({
            target: [
                catalogQueries.source,
                catalogQueries.marketplaceId,
                catalogQueries.normalizedTerm,
            ],
            set: { displayTerm: term },
        })
        .returning();
    const [operation] = await db
        .insert(operations)
        .values({
            type: 'catalogSearch',
            targetKey: `${query.id}:${createdAt.getTime()}`,
            input: {},
        })
        .returning();
    const [run] = await db
        .insert(catalogSearchRuns)
        .values({
            queryId: query.id,
            operationId: operation.id,
            sourceStartedAt: createdAt,
            sourceCompletedAt: createdAt,
            createdAt,
            trigger: 'requested',
            resultCount: positions.length,
            normalizerVersion: 1,
        })
        .returning();
    if (positions.length) {
        await db.insert(catalogSearchResults).values(
            positions.map(([productId, sourcePosition]) => ({
                runId: run.id,
                productId,
                sourcePosition,
            }))
        );
    }
};
