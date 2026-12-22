import { and, asc, sql } from 'drizzle-orm';
import { db } from '@/db/index';
import {
    spApiBlindspotDueAt,
    spApiBlindspotTracked,
    spApiRefreshDueAt,
    spApiRefreshTracked,
} from '@/db/product-refresh-due';
import { products } from '@/db/schema';

export const SPAPI_REFRESH_BATCH = 2000;
export const SPAPI_BLINDSPOT_BATCH = 350;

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
): Promise<DueProduct[]> =>
    await db
        .select({ marketplaceId: products.marketplaceId, asin: products.asin })
        .from(products)
        .where(
            and(
                spApiBlindspotTracked(products),
                sql`${spApiBlindspotDueAt(products)} <= ${now.toISOString()}::timestamp`
            )
        )
        .orderBy(spApiBlindspotDueAt(products), asc(products.createdAt), asc(products.id))
        .limit(limit);
