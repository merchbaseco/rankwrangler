import { sql } from 'drizzle-orm';
import { db } from '@/db/index';
import { CATALOG_BACKGROUND_SHARE } from '@/services/providers/sp-api/sp-api-catalog-limiter';
import { createSpApiProvider } from '@/services/providers/sp-api/sp-api-provider';

export const SPAPI_REFRESH_BATCH = 2000;
export const SPAPI_BLINDSPOT_BATCH = 350;
export const SPAPI_REFRESH_MINUTES = 10;
export const SP_API_SYNC_BATCH_SIZE = 20;

export const blindspotBudget = ({
    ranked,
    calls,
    errors,
    queued,
    effectiveRps,
}: {
    ranked: number;
    calls: number;
    errors: number;
    queued: boolean;
    effectiveRps: number;
}) => {
    const room = Math.max(0, SPAPI_REFRESH_BATCH - ranked);
    const baseline = Math.min(room, SPAPI_BLINDSPOT_BATCH);
    if (queued || errors || !calls) return baseline;
    const ceiling = Math.floor(
        effectiveRps * CATALOG_BACKGROUND_SHARE * SPAPI_REFRESH_MINUTES * 60
    );
    const spare = Math.max(0, ceiling - calls);
    return Math.min(room, baseline + spare * SP_API_SYNC_BATCH_SIZE, SPAPI_BLINDSPOT_BATCH * 4);
};

export const getBlindspotBudget = async (now: Date, ranked: number) => {
    if (ranked >= SPAPI_REFRESH_BATCH) return 0;
    const catalog = createSpApiProvider()
        .getOperationRateLimiterStats()
        .find(row => row.operationId === 'catalog.searchCatalogItems');
    const since = new Date(now.getTime() - SPAPI_REFRESH_MINUTES * 60_000);
    const [recent] = await db.execute<{ calls: number; errors: number; pending: boolean }>(sql`
        select count(*)::int calls, count(*) filter (where is_error or status_code=429)::int errors,
            (exists (select 1 from product_ingest_queue where created_at <= ${since.toISOString()}::timestamp)
                or exists (select 1 from product_ingest_queue offset ${SP_API_SYNC_BATCH_SIZE})) pending
        from provider_attempts where provider='spapi' and operation='spapi.catalog.search'
            and attempted_at > ${since.toISOString()}::timestamp and attempted_at <= ${now.toISOString()}::timestamp
    `);
    return blindspotBudget({
        ...recent,
        ranked,
        queued: recent.pending || Boolean(catalog?.queued),
        effectiveRps: catalog?.effectiveRps ?? 0,
    });
};
