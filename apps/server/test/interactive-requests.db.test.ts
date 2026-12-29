import { afterAll, beforeAll, describe, expect, it, setSystemTime } from 'bun:test';
import { sql } from 'drizzle-orm';
import type { Context } from '@/api/context';
import { keywordDirectoryFacetsInput } from '@/api/keyword-directory-input';
import { appRouter } from '@/api/router';
import { db, runBackground, runInteractive } from '@/db/index';
import { runSearchRead } from '@/db/product-search-read';
import { readKeywordDirectoryFacets } from '@/db/keyword-directory-facets';
import {
    eventLogs,
    jobExecutions,
    keepaCategories,
    productFacetValues,
    productShortNames,
    providerAttempts,
} from '@/db/schema';
import { mintSeedAsin } from '@/dev-seed/identity';
import { buildDevSeedPlan } from '@/dev-seed/plan';
import { writeDevSeedPlan } from '@/dev-seed/write-plan';
import { SPAPI_US_MARKETPLACE_ID } from '@/services/spapi/marketplaces';
import { resetDiscoveryFixture } from './discovery-fixture';

describe.skipIf(process.env.RUN_CATALOG_DB_TESTS !== 'true')('interactive request paths', () => {
    const caller = appRouter.createCaller(adminContext());
    const now = new Date();
    const view = { asOf: new Date(now.getTime() + 60_000).toISOString(), sort: 'newest' as const };

    beforeAll(async () => {
        setSystemTime(now);
        await resetDiscoveryFixture();
        await db.execute(sql`truncate ${productFacetValues}, ${keepaCategories} cascade`);
        await writeDevSeedPlan(buildDevSeedPlan({ now }));
    });
    afterAll(async () => {
        setSystemTime();
        await resetDiscoveryFixture();
        await db.execute(
            sql`truncate ${providerAttempts}, ${eventLogs}, ${jobExecutions}, ${productFacetValues},
                ${keepaCategories}, ${productShortNames} cascade`
        );
    });

    it('serves the keyword directory, its rows and its stage counts', async () => {
        const directory = await onBothPools(() =>
            caller.api.app.keywordDirectory({ stage: [], page: 1, pageSize: 25, sort: 'newest' })
        );
        expect(directory.interactive.items.length).toBeGreaterThan(5);
        expect(directory.interactive).toEqual(directory.background);

        const terms = directory.interactive.items.slice(0, 10).map(item => item.term);
        const rows = await onBothPools(() => caller.api.app.keywordDirectoryRows({ terms, view }));
        expect(rows.interactive.map(row => row.term).sort()).toEqual([...terms].sort());
        expect(rows.interactive).toEqual(rows.background);

        const counts = await onBothPools(() => caller.api.app.keywordDirectoryCounts({}));
        expect(Object.values(counts.interactive).some(count => Number(count) > 0)).toBe(true);
        expect(counts.interactive).toEqual(counts.background);
    });

    it('serves the keyword facets the background read derives', async () => {
        const input = { search: 'a', stage: [] };
        const interactive = await runInteractive(() =>
            caller.api.app.keyword.directoryFacets(input)
        );
        const background = await runBackground(() =>
            readKeywordDirectoryFacets(keywordDirectoryFacetsInput.parse(input))
        );
        expect(withoutTimes(interactive)).toEqual(withoutTimes(background));
    });

    it('serves system status', async () => {
        const status = await onBothPools(() => caller.api.app.system.status());
        expect(status.interactive.products.total).toBeGreaterThan(0);
        expect(withoutTimes(status.interactive)).toEqual(withoutTimes(status.background));
    });

    it('keeps a third connection available and restores the timeout after searches', async () => {
        await runInteractive(async () => {
            const statement = sql`select current_setting('statement_timeout') as timeout,
                current_setting('cpu_index_tuple_cost') as cost`;
            const [before] = await db.execute(statement);
            let release = () => {};
            const held = new Promise<void>(resolve => {
                release = resolve;
            });
            let ready = () => {};
            const both = new Promise<void>(resolve => {
                ready = resolve;
            });
            let active = 0;
            const reads = (['rankedTitle', 'grid'] as const).map(kind =>
                runSearchRead('test', async tx => {
                    const [row] = await tx.execute(statement);
                    if (++active === 2) ready();
                    await held;
                    return row;
                }, kind)
            );
            try {
                await both;
                expect((await db.execute(statement))[0]).toEqual(before);
            } finally {
                release();
            }
            expect(await Promise.all(reads)).toEqual([
                { timeout: '10s', cost: '0.1' },
                { timeout: '10s', cost: before.cost },
            ]);
            await Promise.all(
                Array.from({ length: 3 }, async () => {
                    expect((await db.execute(statement))[0]).toEqual(before);
                })
            );
        });
    });

    it('rolls back search settings after a failed first statement on either pool', async () => {
        const statement = sql`select current_setting('statement_timeout') as timeout,
            current_setting('cpu_index_tuple_cost') as cost`;
        for (const pool of [runInteractive, runBackground]) {
            await pool(async () => {
                const [before] = await db.execute(statement);
                const failed = runSearchRead('test', async tx => {
                    await tx.execute(sql`select 1 / 0`);
                }, 'rankedTitle');
                await expect(failed).rejects.toThrow();
                const [after] = await db.execute(statement);
                expect(after).toEqual(before);
                const [next] = await runSearchRead('test', async tx => tx.execute(statement));
                expect(next).toEqual({ timeout: '10s', cost: before.cost });
            });
        }
    });

    it('uses bitmap reads only inside the exact title count transaction', async () => {
        const setting = sql`select current_setting('enable_indexscan') as enabled`;
        await runInteractive(async () => {
            const [before] = await db.execute(setting);
            const [exact] = await runSearchRead('test', async tx => tx.execute(setting), 'exactTitle');
            expect(exact.enabled).toBe('off');
            const [other] = await runSearchRead('test', async tx => tx.execute(setting), 'aggregate');
            expect(other).toEqual(before);
        });
    });

    it('serves Product search and a Product', async () => {
        const input = { sort: 'salesRankAsc' as const, recordInterest: false, pageSize: 20 };
        const search = await onBothPools(() => caller.api.app.product.search(input));
        expect(search.interactive.items.length).toBeGreaterThan(5);
        expect(withoutTimes(search.interactive)).toEqual(withoutTimes(search.background));

        const asin = mintSeedAsin(1);
        const product = await onBothPools(() =>
            caller.api.app.product.get({
                marketplaceId: SPAPI_US_MARKETPLACE_ID,
                asin,
            })
        );
        expect(product.interactive.product?.asin).toBe(asin);
        expect(withoutTimes(product.interactive)).toEqual(withoutTimes(product.background));
    });
});

const onBothPools = async <T>(work: () => Promise<T>) => ({
    interactive: await runInteractive(work),
    background: await runBackground(work),
});

const withoutTimes = (value: unknown): unknown =>
    JSON.parse(
        JSON.stringify(value, (key, field) =>
            ['observedAt', 'checkedAt', 'latencyMs', 'durationMs', 'generatedAt'].includes(key)
                ? undefined
                : field
        )
    );

const adminContext = () =>
    ({
        user: { sub: 'mbu_interactive_test' },
        isAdmin: true,
        authType: 'access',
        credentialKind: 'session',
        authExpiresAtMs: null,
        accessPrincipal: {
            id: '11111111-1111-4111-8111-111111111111',
            service: 'rankwrangler',
            merchbaseUserId: 'mbu_interactive_test',
        },
        accessError: null,
        request: { headers: {} },
    }) as Context;
