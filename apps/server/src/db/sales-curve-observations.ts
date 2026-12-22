import { sql } from 'drizzle-orm';
import type { SalesObservation } from '@/services/sales-curve-fit';
import { db } from './index';
import { products } from './product-schema';

export const MERCH_ROOT_CATEGORY_ID = 7_141_123_011;
// WARNING: The same rank sells more in Q4 than in spring, so a longer window mixes seasons.
export const SALES_CURVE_WINDOW_DAYS = 30;
const BINS_PER_LOG = 8;
const DAY_MS = 86_400_000;

// WARNING: a missing badge means under 50 a month only if Keepa read the Product; never count unread ones
export const readSalesCurveObservations = async (
    marketplaceId: string,
    now = new Date()
): Promise<SalesObservation[]> => {
    const since = new Date(now.getTime() - SALES_CURVE_WINDOW_DAYS * DAY_MS).toISOString();
    const rows = await db.execute<{ bin: number; sold: number | null; count: number }>(sql`
        select round(ln(${products.keepaCurrentBsr}) * ${sql.raw(String(BINS_PER_LOG))})::int bin,
            ${products.keepaMonthlySold} sold, count(*)::int count
        from ${products}
        where ${products.marketplaceId} = ${marketplaceId}
            and ${products.isMerchListing} = true
            and ${products.amazonListingStatus} = 'active'
            and ${products.rootCategoryId} = ${MERCH_ROOT_CATEGORY_ID}
            and ${products.keepaFetchedAt} >= ${since}::timestamp
            and ${products.keepaCurrentBsr} > 0
        group by 1, 2`);
    return rows.map(row => ({
        bsr: Math.exp(row.bin / BINS_PER_LOG),
        sold: row.sold,
        count: row.count,
    }));
};
