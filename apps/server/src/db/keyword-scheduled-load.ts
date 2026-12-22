import { sql } from 'drizzle-orm';
import { catalogQueries } from './catalog-search-schema';
import type { db } from './index';

type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

// WARNING: keep the literal inline; a bound parameter misses the catalog_queries_scheduled_idx predicate
export const scheduledKeyword = sql`${catalogQueries.tier} <> 'stored'`;

export const readScheduledKeywordLoad = async (tx: Transaction, headCost: number) => {
    const [row] = await tx
        .select({
            daily: sql<number>`coalesce(sum(${headCost}::numeric / greatest(${catalogQueries.intervalDays}, 1)), 0)::float`,
            unobserved: sql<number>`(count(*) filter (where ${catalogQueries.latestSuccessfulRunAt} is null))::int`,
        })
        .from(catalogQueries)
        .where(scheduledKeyword);
    return { daily: row?.daily ?? 0, unobserved: row?.unobserved ?? 0 };
};
