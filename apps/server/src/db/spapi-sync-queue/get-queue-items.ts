import { and, eq, sql } from 'drizzle-orm';
import { db } from '@/db/index.js';
import { products, spApiSyncQueue } from '@/db/schema.js';

const US_MARKETPLACE_ID = 'ATVPDKIKX0DER';

export async function getSpApiSyncQueueItems(limit: number = 20) {
    const [firstMarketplace] = await db
        .select({
            marketplaceId: spApiSyncQueue.marketplaceId,
        })
        .from(spApiSyncQueue)
        .orderBy(
            sql`CASE WHEN ${spApiSyncQueue.marketplaceId} = ${US_MARKETPLACE_ID} THEN 0 ELSE 1 END`,
            spApiSyncQueue.marketplaceId,
            spApiSyncQueue.createdAt
        )
        .limit(1);

    if (!firstMarketplace) {
        return [];
    }

    const batch = db
        .select()
        .from(spApiSyncQueue)
        .where(eq(spApiSyncQueue.marketplaceId, firstMarketplace.marketplaceId))
        .orderBy(spApiSyncQueue.createdAt)
        .limit(limit)
        .as('batch');

    return await db
        .select({
            id: batch.id,
            marketplaceId: batch.marketplaceId,
            asin: batch.asin,
            createdAt: batch.createdAt,
            wasUnranked: sql<boolean>`${products.spApiFetchedAt} is not null
                and ${products.isMerchListing} and ${products.amazonListingStatus} = 'active'
                and ${products.rootCategoryBsr} is null`,
        })
        .from(batch)
        .leftJoin(
            products,
            and(eq(products.marketplaceId, batch.marketplaceId), eq(products.asin, batch.asin))
        )
        .orderBy(batch.createdAt);
}
