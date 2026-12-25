import { afterAll, beforeEach, describe, expect, it } from 'bun:test';
import { eq } from 'drizzle-orm';
import { db } from '@/db/index';
import {
    listStalePendingCatalogSearchOperations,
    releaseCatalogSearchWork,
} from '@/db/catalog-search-operations';
import { claimOperationDispatch, claimOperationWork, mapOperationRecord } from '@/db/operations';
import { catalogQueries, catalogSearchResults, catalogSearchRuns, operations } from '@/db/schema';
import {
    type CatalogSearchOperation,
    dispatchCatalogSearchOperation,
    registerCatalogSearchRunner,
} from '@/services/catalog-search';

const describeCatalogDb =
    process.env.RUN_CATALOG_DB_TESTS === 'true' &&
    process.env.RANKWRANGLER_DATABASE_NAME === 'rankwrangler_catalog_test'
        ? describe
        : describe.skip;

describeCatalogDb('Catalog search dispatch', () => {
    const started: string[] = [];

    beforeEach(async () => {
        started.length = 0;
        registerCatalogSearchRunner(operationId => {
            started.push(operationId);
            return true;
        });
        await db.delete(catalogSearchResults);
        await db.delete(catalogSearchRuns);
        await db.delete(operations);
        await db.delete(catalogQueries);
    });
    afterAll(() => registerCatalogSearchRunner(null));

    it('starts an interactive search in process at once, and only once', async () => {
        const operation = await insertOperation('interactive');

        expect(await dispatchCatalogSearchOperation(operation)).toBe(true);
        expect(await dispatchCatalogSearchOperation(operation)).toBe(false);

        expect(started).toEqual([operation.id]);
        const [row] = await db.select().from(operations).where(eq(operations.id, operation.id));
        expect(row?.dispatchedAt).not.toBeNull();
    });

    it('respects the retry time at recovery, dispatch and worker claim', async () => {
        const op = await insertOperation('scheduled');
        const now = new Date();
        const retry = new Date(now.getTime() + 3_600_000);
        await claimOperationDispatch(op.id, now);
        await claimOperationWork(op.id, now);
        await releaseCatalogSearchWork(op.id, now, retry);
        const early = new Date(retry.getTime() - 1);
        expect(await listStalePendingCatalogSearchOperations(early)).toHaveLength(0);
        expect(await claimOperationDispatch(op.id, early)).toBe(false);
        expect(await claimOperationWork(op.id, early)).toBeNull();
        expect(await listStalePendingCatalogSearchOperations(retry)).toHaveLength(1);
        expect(await claimOperationDispatch(op.id, retry)).toBe(true);
        expect(await claimOperationWork(op.id, retry)).not.toBeNull();
    });

    it('recovers a crashed worker without resetting its lease on redispatch', async () => {
        const op = await insertOperation('interactive');
        const now = new Date();
        const started = new Date(now.getTime() + 60_000);
        await claimOperationDispatch(op.id, now);
        await claimOperationWork(op.id, started);
        expect(await claimOperationDispatch(op.id, new Date(now.getTime() + 300_000))).toBe(false);
        const expired = new Date(started.getTime() + 300_000);
        expect(await claimOperationDispatch(op.id, expired)).toBe(true);
        expect(await claimOperationWork(op.id, expired)).not.toBeNull();
        expect(await claimOperationWork(op.id, expired)).toBeNull();
    });

    it('leaves scheduled searches to the queue', async () => {
        const operation = await insertOperation('scheduled');

        await dispatchCatalogSearchOperation(operation);

        expect(started).toEqual([]);
    });
});

const insertOperation = async (priority: 'interactive' | 'scheduled') => {
    const [query] = await db
        .insert(catalogQueries)
        .values({
            source: 'keepa',
            marketplaceId: 'ATVPDKIKX0DER',
            normalizedTerm: `in process ${priority}`,
            displayTerm: `in process ${priority}`,
        })
        .returning({ id: catalogQueries.id });
    if (!query) throw new Error('Test Catalog query was not created.');
    const [row] = await db
        .insert(operations)
        .values({
            type: 'catalogSearch',
            targetKey: query.id,
            input: {
                queryId: query.id,
                marketplaceId: 'ATVPDKIKX0DER',
                term: `in process ${priority}`,
                page: 0,
                priority,
                trigger: 'requested',
                ownerMerchbaseUserId: 'mbu_dispatch_test',
            },
        })
        .returning();
    if (!row) throw new Error('Test Operation was not created.');
    return mapOperationRecord(row) as CatalogSearchOperation;
};
