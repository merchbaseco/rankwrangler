import { beforeAll, describe, expect, it } from 'bun:test';
import { sql } from 'drizzle-orm';
import { productSearchFacetsInput, productSearchInput } from '@/api/product-search-input';
import { db } from '@/db/index';
import { searchStoredProducts } from '@/db/product-search';
import { readProductSearchFacetsWithSeasonality } from '@/db/product-search-facets';
import { chooseProductScope, EXACT_SCOPE_ROWS } from '@/db/product-search-scope';
import { readSampledBsrSeries, seasonalityWindow } from '@/db/product-search-seasonality';
import { chooseTextForm } from '@/db/product-search-text-filter';
import { productHistorySeries } from '@/db/schema';

const now = new Date('2026-12-01T12:00:00Z');
const size = EXACT_SCOPE_ROWS + 2;
const lastId = '00000000-0000-4000-8000-000000000001';
const history = { keepaMinutes: [seasonalityWindow(now).start], values: [123] };

describe.skipIf(process.env.RUN_CATALOG_DB_TESTS !== 'true')('product search estimates', () => {
    beforeAll(async () => {
        if (
            process.env.RANKWRANGLER_DATABASE_HOST !== '127.0.0.1' ||
            process.env.RANKWRANGLER_DATABASE_NAME !== 'rankwrangler_catalog_test'
        ) throw new Error('Search tests require the private loopback test database.');
        const [{ jit }] = await db.execute<{ jit: string }>(sql`select current_setting('jit') jit`);
        if (jit !== 'off') throw new Error('Search tests need JIT off, as production runs it.');
        await db.execute(sql`truncate products, official_brands, catalog_queries cascade`);
        await db.execute(sql`
            insert into products (id, marketplace_id, asin, title, is_merch_listing,
                root_category_id, root_category_bsr, has_niche)
            select case when i = ${size} then ${lastId}::uuid else gen_random_uuid() end,
                'ATVPDKIKX0DER', 'B' || lpad((i + 2000)::text, 9, '0'),
                case when i = ${size} then 'Pinwheel Pinwheel' else 'Pinwheel' end,
                i > 0, case when i > 0 then 100 else 200 end, i, i = ${size}
            from generate_series(-1999, ${size}::int) i`);
        await db.insert(productHistorySeries).values({
            productId: lastId,
            source: 'keepa',
            metric: 'bsr_main',
            categoryId: 100,
            keepaMinutes: history.keepaMinutes,
            keepaValues: history.values,
        });
        await db.execute(sql`analyze products`);
    }, 20_000);

    it('keeps relevance and its cursor when a common term favors a row scan', async () => {
        const input = productSearchInput.parse({ term: 'pinwheel', sort: 'relevance', limit: 1 });
        expect(await chooseTextForm(input)).toBe('row');
        const first = await searchStoredProducts(input, { curve: null });
        expect(first.items[0].salesRank).toBe(size);
        expect(first.nextCursor).toBeTruthy();
        const next = await searchStoredProducts({ ...input, cursor: first.nextCursor }, { curve: null });
        expect(next.items[0].salesRank).toBeLessThan(size);
    });

    it('keeps chart history beyond the exact read limit for paired and independent reads', async () => {
        const input = productSearchFacetsInput.parse({ categoryIds: [100] });
        expect(await chooseProductScope(input, now, 'where')).toBe('all');
        const combined = await readProductSearchFacetsWithSeasonality(input, now, 'test', 'all');
        expect(combined.facets.total).toBe(size);
        expect(combined.seasonalitySeries).toEqual([history]);
        expect(await readSampledBsrSeries(input, now, 'test')).toEqual([history]);
    });

    it('retains an exact narrowed chart when just the sidebar overflows', async () => {
        const input = productSearchFacetsInput.parse({ categoryIds: [100], niche: 'has' });
        const combined = await readProductSearchFacetsWithSeasonality(input, now, 'test', 'all');
        expect(combined.facets.niche).toEqual({ has: 1, none: size - 1 });
        expect(combined.seasonalitySeries).toBeUndefined();
        expect(await readSampledBsrSeries(input, now, 'test')).toEqual([history]);
    });
});
