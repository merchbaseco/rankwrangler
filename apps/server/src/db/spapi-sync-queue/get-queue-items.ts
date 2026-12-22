import { eq, sql } from 'drizzle-orm';
import { db } from '@/db/index.js';
import { spApiSyncQueue } from '@/db/schema.js';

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

    return await db
        .select()
        .from(spApiSyncQueue)
        .where(eq(spApiSyncQueue.marketplaceId, firstMarketplace.marketplaceId))
        .orderBy(spApiSyncQueue.createdAt)
        .limit(limit);
}
