import { beforeEach, describe, expect, it } from 'bun:test';
import { and, sql } from 'drizzle-orm';
import { appProductSearchInput } from '@/api/product-search-input';
import { db } from '@/db/index';
import { productSearchFilters } from '@/db/product-search-filters';
import { probedPageIds, rankPageIds, rankProbe } from '@/db/product-search-query';
import { products } from '@/db/schema';

const market = 'ATVPDKIKX0DER';
const input = appProductSearchInput.parse({
    term: 'shirt',
    tiers: ['slow'],
    sort: 'salesRankAsc',
    includeOfficialBrands: true,
});
const where = productSearchFilters(input, new Date(), 'rankPage').where;
const page = async (offset: number, afterNull?: string, matches = 1_700_000) => {
    const cursor = afterNull ? { id: afterNull, value: null } : null;
    const probe = await rankProbe(input, cursor, offset + 3, async () => matches);
    if (!probe) throw new Error('Expected a broad ranked search');
    const after = afterNull ? sql`root_category_bsr is null and id > ${afterNull}` : undefined;
    const ids = probedPageIds(probe, and(where, after), 2, offset);
    const rows = await db.execute<{ asin: string }>(sql`
        select asin from products where id = any(array(${ids}))
        order by root_category_bsr asc nulls last, id`);
    return rows.map(row => row.asin);
};

describe.skipIf(process.env.RUN_CATALOG_DB_TESTS !== 'true')('ranked title probe', () => {
    beforeEach(async () => {
        if (
            process.env.RANKWRANGLER_DATABASE_HOST !== '127.0.0.1' ||
            process.env.RANKWRANGLER_DATABASE_NAME !== 'rankwrangler_catalog_test'
        ) throw new Error('Rank tests require the private loopback test database.');
        await db.execute(sql`truncate products cascade`);
    });

    it('keeps sparse matches on either side of one million and sees a new leader immediately', async () => {
        const ranks = [-1, 0, 999_999, 1_000_000, 1_000_000, null];
        const values = ranks.map((rootCategoryBsr, i) => ({
            marketplaceId: market,
            id: `00000000-0000-4000-8000-00000000000${i}`,
            asin: `B00000000${i}`,
            title: 'Shirt',
            isMerchListing: true,
            rootCategoryBsr,
        }));
        await db.insert(products).values([...values].reverse());
        const filter = productSearchFilters({ ...input, tiers: [] }, new Date(), 'rankPage').where;
        const read = async (size: number) => {
            const rows = await db.execute<{ id: string }>(rankPageIds(filter, size, 0, true));
            return rows.map(row => row.id);
        };
        expect(await read(2)).toEqual(values.slice(0, 3).map(row => row.id));
        expect(await read(5)).toEqual(values.map(row => row.id));
        await db.execute(sql`update products set root_category_bsr = -2 where root_category_bsr is null`);
        expect(await read(2)).toEqual([values[5].id, values[0].id, values[1].id]);
    });

    it('keeps nonpositive ranks, tied IDs, offsets and the unranked cursor tail', async () => {
        const ranks = [-1, 0, 1_000_000, 1_000_001, 1_000_001, 1_000_002, null, null, null, null];
        const values = ranks.map((rootCategoryBsr, i) => ({
            marketplaceId: market,
            id: `00000000-0000-4000-8000-00000000000${i}`,
            asin: `B00000000${i}`,
            title: 'Shirt',
            isMerchListing: true,
            rootCategoryBsr,
        }));
        await db.insert(products).values([...values].reverse());
        expect(await page(0)).toEqual(['B000000000', 'B000000001', 'B000000003']);
        expect(await page(2)).toEqual(['B000000003', 'B000000004', 'B000000005']);
        expect(await page(4)).toEqual(['B000000005', 'B000000006', 'B000000007']);
        expect(await page(0, values[6].id)).toEqual(['B000000007', 'B000000008', 'B000000009']);
        for (const offset of [0, 2, 4]) {
            expect(await page(offset, undefined, 180_000)).toEqual(await page(offset));
        }
    });

    it('crosses a sparse rank window without losing the boundary or the next page', async () => {
        const ranks = [1_000_001, 1_050_000, 1_100_000, 1_100_001, 2_000_000, null];
        await db.insert(products).values(ranks.map((rootCategoryBsr, i) => ({
            marketplaceId: market,
            asin: `B00000000${i}`,
            title: 'Shirt',
            isMerchListing: true,
            rootCategoryBsr,
        })));
        expect(await page(0, undefined, 180_000)).toEqual(['B000000000', 'B000000001', 'B000000002']);
        expect(await page(2, undefined, 180_000)).toEqual(['B000000002', 'B000000003', 'B000000004']);
        expect(await page(4, undefined, 180_000)).toEqual(['B000000004', 'B000000005']);
    });

    it('widens across the first rank boundary and keeps tied results in ID order', async () => {
        const ranks = [0, 1_060_000, 1_060_001, 1_060_001, 1_060_002, 1_300_001, null];
        await db.insert(products).values(ranks.map((rootCategoryBsr, i) => ({
            marketplaceId: market,
            id: `00000000-0000-4000-8000-00000000000${i}`,
            asin: `B00000000${i}`,
            title: 'Shirt',
            isMerchListing: true,
            rootCategoryBsr,
        })).reverse());
        for (const offset of [0, 2, 4]) {
            const expected = ranks.slice(offset, offset + 3).map((_, i) => `B00000000${offset + i}`);
            expect(await page(offset, undefined, 70_000)).toEqual(expected);
        }
    });

    it('falls back when a matching rank lies past a long run of unrelated titles', async () => {
        await db.execute(sql`
            insert into products (marketplace_id, asin, title, is_merch_listing, root_category_bsr)
            select ${market}, 'B' || lpad(i::text, 9, '0'),
                case when i < 6001 then 'Other' else 'Shirt' end, true,
                case when i <= 6001 then i - 6001 else 1000000 + i end
            from generate_series(1, 6004) i`);
        expect(await page(0)).toEqual(['B000006001', 'B000006002', 'B000006003']);
    });
});
