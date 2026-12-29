import { beforeEach, describe, expect, it } from 'bun:test';
import { sql } from 'drizzle-orm';
import { readDataHealth } from '@/db/data-health';
import { db } from '@/db/index';
import { refreshProductStats } from '@/db/product-stats';
import { jobExecutions, keepaHistoryRefreshQueue, products, spApiSyncQueue } from '@/db/schema';
import { getSpApiSyncQueueItems } from '@/db/spapi-sync-queue/get-queue-items';
import { providerAttempts } from '@/db/provider-telemetry-schema';
import { SPAPI_US_MARKETPLACE_ID } from '@/services/spapi/marketplaces';
import { getSystemStatus } from '@/services/system-status';
import { resetDiscoveryFixture } from './discovery-fixture';

const NOW = new Date('2026-08-15T12:00:00.000Z');
const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

describe.skipIf(process.env.RUN_CATALOG_DB_TESTS !== 'true')('system status reads', () => {
    beforeEach(async () => {
        await resetDiscoveryFixture();
        await db.delete(providerAttempts);
    });

    it('reports nothing counted before the first snapshot', async () => {
        await insertProduct({ asin: 'B0STAT0001', bsr: 40_000 });

        const status = await getSystemStatus(NOW);

        expect(status).toMatchObject({ countedAt: null, products: null, calls: [] });
    });

    it('splits the Merch catalog by sales-history sync status', async () => {
        await insertProduct({ asin: 'B0STAT0001', keepaFetchedAt: hoursBefore(1), bsr: 40_000 });
        await insertProduct({
            asin: 'B0STAT0002',
            bsr: 2_000_000,
            keepaFetchedAt: hoursBefore(48),
        });
        await insertProduct({ asin: 'B0STAT0003', keepaFetchedAt: null, bsr: 500_000 });
        await insertProduct({ asin: 'B0STAT0004', keepaFetchedAt: null, bsr: 2_000_000 });
        await insertProduct({
            asin: 'B0STAT0008',
            keepaFetchedAt: null,
            bsr: null,
            admitted: false,
        });
        await insertProduct({
            asin: 'B0STAT0009',
            keepaFetchedAt: null,
            bsr: 200_000,
            admitted: false,
        });
        await insertProduct({ asin: 'B0STAT0005', bsr: 40_000, isMerchListing: false });
        await insertProduct({ asin: 'B0STAT0006', bsr: 40_000, createdAt: hoursBefore(2) });
        await insertProduct({
            asin: 'B0STAT0007',
            bsr: 90_000,
            admitted: false,
            amazonListingStatus: 'deleted',
        });
        await insertProduct({
            asin: 'B0STAT0010',
            bsr: null,
            admitted: false,
            amazonListingStatus: 'deleted',
        });
        await count();

        const status = await getSystemStatus(NOW);

        expect(status.countedAt).toBe(NOW.toISOString());
        expect(status.products).toEqual({
            total: 10,
            merch: 7,
            new24h: 1,
            breakdown: { autoTracked: 4, onDemand: 2, noBsr: 1 },
            history: {
                withHistory: 2,
                autoSynced: 1,
                awaitingFirst: 2,
                awaitingAdmission: 1,
                notTracked: 2,
            },
        });
        expect(status.products).toEqual(await readProductIndexDirectly());
        expect(status.keepa.admission).toEqual({
            state: 'capacity',
            waiting: 1,
            overdue: 2,
            oldestOverdueAt: expect.any(String),
        });
    });

    it('uses the scheduled cutoffs for active Merch and only rechecks previously fetched listings', async () => {
        await db.delete(spApiSyncQueue);
        const items = [40_000, 200_000, 500_000, null, null, null].map((bsr, i) => ({
            asin: `B0STAT000${i}`,
            bsr,
            spApiFetchedAt: i === 4 ? null : hoursBefore(i === 3 ? 31 * 24 : 80),
            admitted: false,
        }));
        for (const item of items) {
            await insertProduct(item);
        }
        const unfetched = { spApiFetchedAt: null, admitted: false };
        await insertProduct({ ...unfetched, asin: 'B0STAT0006', bsr: 23, amazonListingStatus: 'deleted' });
        await insertProduct({ ...unfetched, asin: 'B0STAT0007', bsr: null, isMerchListing: false });
        expect(await count()).toEqual({ daily: 1, otherRanked: 1, unranked: 2 });
        const batch = items.map(({ asin }) => ({ asin, marketplaceId: SPAPI_US_MARKETPLACE_ID }));
        await db.insert(spApiSyncQueue).values(batch);
        const queued = await getSpApiSyncQueueItems();
        expect(queued).toHaveLength(6);
        const rechecks = queued.filter(item => item.wasUnranked).map(item => item.asin);
        expect(rechecks.sort()).toEqual(['B0STAT0003', 'B0STAT0005']);
    });

    it('reports measured totals, retaining the last full scan across queue-only snapshots', async () => {
        await db.delete(jobExecutions);
        await db.delete(keepaHistoryRefreshQueue);
        expect(await readDataHealth(NOW)).toMatchObject({
            backlog: null,
            ranked: null,
            rechecks: null,
        });
        await db.insert(providerAttempts).values([25, 48, 169].map(hours => ({
            attemptedAt: hoursBefore(hours), operation: 'cloudflare.cutout.transform',
            provider: 'cloudflare', latencyMs: 100, isError: hours !== 48,
        })));
        const record = (hours: number, output: unknown, jobName = 'process-spapi-sync-queue') => ({
            startedAt: hoursBefore(hours),
            finishedAt: hoursBefore(hours),
            status: 'success',
            jobName,
            output,
        });
        const backlog = { daily: 1, otherRanked: 2, unranked: 3 };
        await db
            .insert(jobExecutions)
            .values([
                record(
                    2,
                    { backlog, observedAt: hoursBefore(2).toISOString() },
                    'refresh-product-stats'
                ),
                record(1, { observedAt: hoursBefore(1).toISOString() }, 'refresh-product-stats'),
                record(1, { unrankedRechecks: 5, newlyRanked: 1 }),
                record(2, { unrankedRechecks: 15, newlyRanked: 0 }),
                record(3, { queueCount: 10 }),
                record(25, { unrankedRechecks: 30, newlyRanked: 4 }),
                { ...record(4, { unrankedRechecks: 20, newlyRanked: 3 }), status: 'failed' },
            ]);
        await db.insert(keepaHistoryRefreshQueue).values(
            [1, 2].map(attemptCount => ({
                asin: `B0STAT000${attemptCount}`,
                marketplaceId: SPAPI_US_MARKETPLACE_ID,
                attemptCount,
            }))
        );
        expect(await readDataHealth(NOW)).toMatchObject({
            backlog,
            countedAt: hoursBefore(2).toISOString(),
            snapshotAt: hoursBefore(1).toISOString(),
            rechecks: 20,
            ranked: 1,
            repeatFailures: 1,
            cutouts: { attempts: 2, errors: 1 },
        });
    });

    it('counts throttles apart from other provider errors', async () => {
        await insertAttempt({ statusCode: 200, isError: false });
        await insertAttempt({ statusCode: 429, isError: true });
        await insertAttempt({ statusCode: 429, isError: true });
        await insertAttempt({ statusCode: 500, isError: true });
        await insertAttempt({ statusCode: null, isError: true, at: hoursBefore(3) });
        await insertAttempt({ statusCode: 200, isError: false, at: hoursBefore(3) });
        await insertAttempt({ statusCode: 200, isError: false, at: hoursBefore(25) });
        await insertAttempt({ statusCode: 200, isError: false, operation: 'spapi.token' });
        await count();

        const { calls } = await getSystemStatus(NOW);

        expect(calls).toEqual([
            {
                provider: 'spapi',
                operation: 'spapi.catalog.search',
                calls1h: 4,
                calls24h: 6,
                throttled24h: 2,
                errors24h: 2,
                errorHours24h: 2,
            },
        ]);
    });
});

const count = () => db.transaction(tx => refreshProductStats(tx, NOW));

const hoursBefore = (hours: number) => new Date(NOW.getTime() - hours * HOUR_MS);

const readProductIndexDirectly = async () => {
    const merch = sql`is_merch_listing and amazon_listing_status='active'`;
    const tracked = sql`${merch} and history_admission_state='admitted'
        and root_category_bsr is not null and root_category_bsr < 1000000`;
    const waiting = sql`${merch} and history_admission_state<>'admitted'
        and root_category_bsr is not null and root_category_bsr < 1000000`;
    const [row] = await db.execute<Record<string, number>>(sql`
        select count(*)::int total,
            count(*) filter (where ${merch})::int merch,
            count(*) filter (where created_at > ${NOW.toISOString()}::timestamp - interval '24 hours')::int new_24h,
            count(*) filter (where ${tracked} or ${waiting})::int auto_tracked,
            count(*) filter (where ${merch} and root_category_bsr >= 1000000)::int on_demand,
            count(*) filter (where ${merch} and root_category_bsr is null)::int no_bsr,
            count(*) filter (where ${merch} and keepa_fetched_at is not null and not (${waiting}))::int with_history,
            count(*) filter (where ${tracked} and keepa_fetched_at is not null)::int auto_synced,
            count(*) filter (where ${tracked} and keepa_fetched_at is null)::int awaiting_first,
            count(*) filter (where ${waiting})::int awaiting_admission,
            count(*) filter (where ${merch} and keepa_fetched_at is null and not (${tracked}) and not (${waiting}))::int not_tracked
        from products`);
    return {
        total: row.total,
        merch: row.merch,
        new24h: row.new_24h,
        breakdown: {
            autoTracked: row.auto_tracked,
            onDemand: row.on_demand,
            noBsr: row.no_bsr,
        },
        history: {
            withHistory: row.with_history,
            autoSynced: row.auto_synced,
            awaitingFirst: row.awaiting_first,
            awaitingAdmission: row.awaiting_admission,
            notTracked: row.not_tracked,
        },
    };
};

const insertProduct = async ({
    asin,
    bsr,
    isMerchListing = true,
    keepaFetchedAt = null,
    createdAt = new Date(NOW.getTime() - 30 * DAY_MS),
    admitted = true,
    spApiFetchedAt = hoursBefore(6),
    amazonListingStatus = 'active',
}: {
    asin: string;
    bsr: number | null;
    isMerchListing?: boolean;
    keepaFetchedAt?: Date | null;
    createdAt?: Date;
    admitted?: boolean;
    spApiFetchedAt?: Date | null;
    amazonListingStatus?: 'active' | 'deleted';
}) => {
    await db.insert(products).values({
        amazonListingStatus,
        asin,
        createdAt,
        ...(admitted
            ? {
                  historyAdmissionReason: 'legacy' as const,
                  historyAdmissionState: 'admitted' as const,
                  historyAdmittedAt: createdAt,
              }
            : {}),
        isMerchListing,
        keepaFetchedAt,
        marketplaceId: SPAPI_US_MARKETPLACE_ID,
        rootCategoryBsr: bsr,
        spApiFetchedAt,
    });
};

const insertAttempt = async ({
    isError,
    statusCode,
    at = new Date(NOW.getTime() - 10 * 60 * 1000),
    operation = 'spapi.catalog.search',
}: {
    isError: boolean;
    statusCode: number | null;
    at?: Date;
    operation?: string;
}) => {
    await db.insert(providerAttempts).values({
        attemptedAt: at,
        isError,
        latencyMs: 120,
        operation,
        provider: 'spapi',
        statusCode,
    });
};
