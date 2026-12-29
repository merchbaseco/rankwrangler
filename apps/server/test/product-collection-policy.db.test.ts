import { beforeEach, describe, expect, it } from 'bun:test';
import { sql } from 'drizzle-orm';
import { db } from '@/db/index';
import { keepaRefreshInterval } from '@/db/product-refresh-due';
import { readProductStats, refreshProductStats } from '@/db/product-stats';
import { products, providerAttempts, spApiSyncQueue } from '@/db/schema';
import { reprocessStaleProducts } from '@/jobs/reprocess-stale-products';
import { admitProductHistory } from '@/services/product-history-admission';
import {
    getHistoryAdmissionOverload,
    KEEPA_ADMISSION_OVERLOAD_MIN_OVERDUE,
} from '@/services/product-history-overload';
import { shouldKeepaHistoryRefreshAsin } from '@/services/product-history-eligibility';
import { listDueSpApiBlindspots } from '@/services/spapi-refresh-selection';

const market = 'ATVPDKIKX0DER';
const now = new Date('2026-10-23T12:00:00Z');

describe.skipIf(process.env.RUN_CATALOG_DB_TESTS !== 'true')('product collection admission', () => {
    beforeEach(async () => {
        if (
            process.env.RANKWRANGLER_DATABASE_HOST !== '127.0.0.1' ||
            process.env.RANKWRANGLER_DATABASE_NAME !== 'rankwrangler_catalog_test'
        ) {
            throw new Error('Collection tests require the private loopback database.');
        }
        await db.execute(sql`truncate products, product_stats cascade`);
    });

    it('defaults new identities to no standing history, including incidental fresh history', async () => {
        await insert('B000000001', { keepaFetchedAt: now });
        const [product] = await db.select().from(products);
        expect(product.historyAdmissionState).toBe('notAdmitted');
        expect(product.historyAdmittedAt).toBeNull();
        expect(
            await shouldKeepaHistoryRefreshAsin({ marketplaceId: market, asin: product.asin })
        ).toEqual({ shouldRefresh: false, reason: 'not_admitted' });
    });

    it('admits only the affordable cohort and records capacity pauses', async () => {
        await insert('B000000001');
        await insert('B000000002', { createdAt: new Date('2026-10-02T12:00:00Z') });
        await count(now);
        const result = await admitProductHistory({ refillRate: 0.0005, productCost: 1 }, now);
        expect(result.admitted).toBe(1);
        expect(result.paused).toBe(1);
        const rows = await db.select().from(products).orderBy(products.asin);
        expect(rows.map(row => row.historyAdmissionState)).toEqual(['admitted', 'paused']);
        expect(rows[0].historyAdmissionReason).toBe('capacity');
        expect(rows[0].historyAdmittedAt).toBeInstanceOf(Date);
        expect(rows[1].historyAdmittedAt).toBeNull();
    });

    it('unknown capacity never admits and overload preserves existing admissions', async () => {
        await insert('B000000001');
        await count(now);
        expect((await admitProductHistory(null, now)).admitted).toBe(0);
        await db.execute(sql`truncate products, product_stats cascade`);
        await seedOverdueAdmitted(KEEPA_ADMISSION_OVERLOAD_MIN_OVERDUE, {
            historyAdmittedAt: new Date('2026-10-15T12:00:00Z'),
            keepaFetchedAt: null,
        });
        await insert('B099999999');
        await count(now);
        const result = await admitProductHistory({ refillRate: 20, productCost: 1 }, now);
        expect(result.admitted).toBe(0);
        expect(result.paused).toBe(1);
        const [candidate] = await db
            .select()
            .from(products)
            .where(sql`${products.asin} = 'B099999999'`);
        expect(candidate.historyAdmissionState).toBe('paused');
        const [{ admittedCount }] = await db.execute<{ admittedCount: number }>(
            sql`select count(*)::int "admittedCount" from products where history_admission_state = 'admitted'`
        );
        expect(admittedCount).toBe(KEEPA_ADMISSION_OVERLOAD_MIN_OVERDUE);
    });

    it('gives newly due listings a share of spare calls without displacing the oldest rechecks', async () => {
        await db.delete(spApiSyncQueue);
        await db.delete(providerAttempts);
        const at = new Date('2026-10-23T12:00:00Z');
        await db.insert(providerAttempts).values({
            provider: 'spapi', operation: 'spapi.catalog.search', statusCode: 200, isError: false,
            attemptedAt: at, latencyMs: 100,
        });
        await db.execute(sql`insert into products (marketplace_id, asin, is_merch_listing, created_at, sp_api_fetched_at)
            select ${market}, 'B' || lpad(n::text, 9, '0'), true,
                ${at.toISOString()}::timestamp - interval '100 days',
                ${at.toISOString()}::timestamp - interval '50 days' + n * interval '1 second'
            from generate_series(1, 1500) n`);
        const seen = new Date(at.getTime() - 3 * 86400000 - 60000);
        await db.insert(products).values({
            marketplaceId: market, asin: 'B0RECENT01', isMerchListing: true,
            createdAt: seen, spApiFetchedAt: seen,
        });
        await db.insert(spApiSyncQueue).values({
            marketplaceId: market, asin: 'B0PENDING1', createdAt: at,
        });
        expect(await reprocessStaleProducts(at)).toMatchObject({ unrankedQueued: 1400 });
        const rows = await db.select({ asin: spApiSyncQueue.asin }).from(spApiSyncQueue);
        const asins = rows.map(row => row.asin);
        expect(asins).toContain('B0RECENT01');
        expect(asins).toContain('B000000001');
        expect(asins).not.toContain('B000001500');
        expect(await reprocessStaleProducts(at)).toMatchObject({ staleProductCount: 350, enqueuedCount: 0 });
        await db.delete(spApiSyncQueue);
        await db.update(providerAttempts).set({ isError: true, statusCode: 429 });
        expect(await reprocessStaleProducts(at)).toMatchObject({ unrankedQueued: 350 });
        await db.delete(spApiSyncQueue);
        await db.delete(providerAttempts);
    });

    it('pauses new admissions when a real backlog of eligible history is seven days overdue', async () => {
        await seedOverdueAdmitted(KEEPA_ADMISSION_OVERLOAD_MIN_OVERDUE, {
            historyAdmittedAt: new Date('2026-10-01T12:00:00Z'),
            keepaFetchedAt: new Date('2026-10-14T12:00:00Z'),
        });
        await insert('B0FRESH001', {
            historyAdmissionState: 'admitted',
            historyAdmissionReason: 'legacy',
            historyAdmittedAt: new Date('2026-10-20T12:00:00Z'),
            keepaFetchedAt: new Date('2026-10-22T13:00:00Z'),
        });
        await count(now);
        const stats = await readProductStats();
        if (!stats) throw new Error('Expected a Product count');
        expect(getHistoryAdmissionOverload(stats, now)).toEqual({
            overdueCount: KEEPA_ADMISSION_OVERLOAD_MIN_OVERDUE,
            oldestOverdueAt: new Date('2026-10-16T12:00:00Z'),
            newAdmissionsPaused: true,
        });
        expect(getHistoryAdmissionOverload(stats, now)).toEqual(await readOverloadDirectly(now));
    });

    it('does not pause when a few old stuck rows coincide with freshly admitted rows awaiting first fetch', async () => {
        await seedOverdueAdmitted(5, {
            historyAdmittedAt: new Date('2026-10-01T12:00:00Z'),
            keepaFetchedAt: new Date('2026-10-10T12:00:00Z'),
        });
        await db.insert(products).values(
            Array.from({ length: KEEPA_ADMISSION_OVERLOAD_MIN_OVERDUE + 20 }, (_, index) => ({
                marketplaceId: market,
                asin: `B0NEW${String(index).padStart(5, '0')}`,
                isMerchListing: true,
                rootCategoryBsr: 100_000,
                createdAt: new Date('2026-10-01T12:00:00Z'),
                historyAdmissionState: 'admitted' as const,
                historyAdmissionReason: 'capacity' as const,
                historyAdmittedAt: new Date(now.getTime() - 5 * 60_000),
                keepaFetchedAt: null,
            }))
        );
        await count(now);
        const stats = await readProductStats();
        if (!stats) throw new Error('Expected a Product count');
        const overload = getHistoryAdmissionOverload(stats, now);
        expect(overload.overdueCount).toBe(KEEPA_ADMISSION_OVERLOAD_MIN_OVERDUE + 25);
        expect(overload.newAdmissionsPaused).toBe(false);
    });

    it('observes no-BSR Merch on probation and cold intervals, and Keepa-only non-Merch once', async () => {
        const daysAgo = (days: number) => new Date(now.getTime() - days * 86400000);
        await insert('B000000001', {
            rootCategoryBsr: null,
            createdAt: daysAgo(4),
            spApiFetchedAt: daysAgo(4),
        });
        await insert('B000000002', {
            rootCategoryBsr: null,
            createdAt: daysAgo(10),
            spApiFetchedAt: daysAgo(6),
        });
        await insert('B000000005', {
            rootCategoryBsr: null,
            createdAt: daysAgo(60),
            spApiFetchedAt: daysAgo(31),
        });
        await insert('B000000006', {
            rootCategoryBsr: null,
            amazonListingStatus: 'deleted',
            spApiFetchedAt: null,
        });
        await insert('B000000007', { isMerchListing: false, spApiFetchedAt: null });
        await insert('B000000008', { isMerchListing: false, spApiFetchedAt: daysAgo(60) });
        const rows = await listDueSpApiBlindspots(now);
        expect(rows.map(row => row.asin).sort()).toEqual([
            'B000000001',
            'B000000005',
            'B000000007',
        ]);
    });
});

const count = (at: Date) => db.transaction(tx => refreshProductStats(tx, at));

const readOverloadDirectly = async (at: Date) => {
    const [row] = await db.execute<{ overdue: number; oldest: string | null }>(sql`
        with due as (
            select coalesce(keepa_fetched_at + ${keepaRefreshInterval(sql.raw('root_category_bsr'))},
                history_admitted_at, created_at) due_at
            from products where history_admission_state='admitted' and amazon_listing_status='active'
                and is_merch_listing and root_category_bsr < 1000000
        ) select count(*) filter (where due_at <= ${at.toISOString()}::timestamp)::int overdue,
            min(due_at) filter (where due_at <= ${at.toISOString()}::timestamp)::text oldest from due`);
    const oldestOverdueAt = row.oldest ? new Date(`${row.oldest}Z`) : null;
    return {
        overdueCount: row.overdue,
        oldestOverdueAt,
        newAdmissionsPaused:
            row.overdue >= KEEPA_ADMISSION_OVERLOAD_MIN_OVERDUE &&
            oldestOverdueAt !== null &&
            at.getTime() - oldestOverdueAt.getTime() >= 7 * 86_400_000,
    };
};

const seedOverdueAdmitted = (
    total: number,
    overrides: Partial<typeof products.$inferInsert>
) =>
    db.insert(products).values(
        Array.from({ length: total }, (_, index) => ({
            marketplaceId: market,
            asin: `B0OVER${String(index).padStart(4, '0')}`,
            isMerchListing: true,
            rootCategoryBsr: 100_000,
            createdAt: new Date('2026-10-01T12:00:00Z'),
            historyAdmissionState: 'admitted' as const,
            historyAdmissionReason: 'legacy' as const,
            ...overrides,
        }))
    );

const insert = (asin: string, overrides: Partial<typeof products.$inferInsert> = {}) =>
    db.insert(products).values({
        marketplaceId: market,
        asin,
        isMerchListing: true,
        rootCategoryBsr: 100_000,
        createdAt: new Date('2026-10-01T12:00:00Z'),
        ...overrides,
    });
