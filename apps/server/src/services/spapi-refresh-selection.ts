import { and, asc, sql } from 'drizzle-orm';
import { db } from '@/db/index';
import {
    spApiBlindspotDueAt,
    spApiBlindspotTracked,
    spApiRefreshDueAt,
    spApiRefreshTracked,
} from '@/db/product-refresh-due';
import { products } from '@/db/schema';

import {
    SPAPI_BLINDSPOT_BATCH,
    SPAPI_REFRESH_BATCH,
    SPAPI_REFRESH_MINUTES,
} from './spapi-refresh-budget';

type DueProduct = { marketplaceId: string; asin: string };

export const listDueSpApiRefreshes = async (
    now: Date,
    limit = SPAPI_REFRESH_BATCH
): Promise<DueProduct[]> =>
    await db
        .select({ marketplaceId: products.marketplaceId, asin: products.asin })
        .from(products)
        .where(
            and(
                spApiRefreshTracked(products),
                sql`${spApiRefreshDueAt(products)} < ${now.toISOString()}::timestamp`
            )
        )
        .orderBy(spApiRefreshDueAt(products), asc(products.id))
        .limit(limit);

export const listDueSpApiBlindspots = async (
    now: Date,
    limit = SPAPI_BLINDSPOT_BATCH
): Promise<DueProduct[]> => {
    if (limit <= 0) return [];
    const due = spApiBlindspotDueAt(products);
    const read = (size: number, recent = false) =>
        db
            .select({ marketplaceId: products.marketplaceId, asin: products.asin })
            .from(products)
            .where(
                and(
                    spApiBlindspotTracked(products),
                    sql`${due} <= ${now.toISOString()}::timestamp`,
                    recent
                        ? sql`${due} > ${now.toISOString()}::timestamp - ${SPAPI_REFRESH_MINUTES} * interval '1 minute'
                    and ${products.createdAt} > ${now.toISOString()}::timestamp - interval '30 days'`
                        : undefined
                )
            )
            .orderBy(due, asc(products.createdAt), asc(products.id))
            .limit(size);

    const oldest = await read(limit);
    const extra = Math.min(limit - SPAPI_BLINDSPOT_BATCH, SPAPI_BLINDSPOT_BATCH);
    if (extra <= 0 || oldest.length < limit) return oldest;
    const recent = await read(extra, true);
    const picked = new Set(recent.map(row => row.marketplaceId + ':' + row.asin));
    return [
        ...recent,
        ...oldest.filter(row => !picked.has(row.marketplaceId + ':' + row.asin)),
    ].slice(0, limit);
};
