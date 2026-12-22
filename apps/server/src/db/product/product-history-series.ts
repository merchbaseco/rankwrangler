import { and, eq, type SQL, sql } from 'drizzle-orm';
import { db } from '@/db/index';
import { productHistorySeries, products } from '@/db/schema';
import { type KeepaHistorySeries, lowestKeepaPoint } from '@/services/keepa-history-series';

type Executor = Pick<typeof db, 'insert'>;

export type SeriesMergePrecedence = 'incoming' | 'stored';

export const writeProductHistorySeries = async (
    executor: Executor,
    productId: string,
    series: readonly KeepaHistorySeries[],
    { source, prefer }: { source: string; prefer: SeriesMergePrecedence }
) => {
    if (series.length === 0) return;
    await executor
        .insert(productHistorySeries)
        .values(
            series.map(entry => ({
                productId,
                source,
                metric: entry.metric,
                categoryId: entry.categoryId,
                keepaMinutes: [...entry.keepaMinutes],
                keepaValues: [...entry.values],
                lowestPoint: lowestKeepaPoint(entry),
            }))
        )
        // WARNING: merge inside ON CONFLICT, under the row lock; read-then-write loses concurrent writers' points
        .onConflictDoUpdate({
            target: [
                productHistorySeries.productId,
                productHistorySeries.source,
                productHistorySeries.metric,
                productHistorySeries.categoryId,
            ],
            set: mergeSeriesOnConflict(prefer),
        });
};

export const mergeSeriesOnConflict = (prefer: SeriesMergePrecedence) => ({
    keepaMinutes: mergedSeriesColumn('m', prefer),
    keepaValues: mergedSeriesColumn('v', prefer),
    lowestPoint: sql.raw(`(
        select coalesce(min(array[merged.v, merged.m]) filter (where merged.v >= 0), '{}'::int[])
        from ${mergedPoints(prefer)} as merged
    )`),
    updatedAt: sql`now()`,
});

export const readLowestSeriesPoint = async (
    product: { marketplaceId: string; asin: string },
    metric: string
) => {
    const [row] = await db.execute<{ best: number[] | null }>(sql`
        with family as (
            select id from products
            where marketplace_id=${product.marketplaceId} and asin=${product.asin}
        ),
        filled as (
            update product_history_series s
            set lowest_point=${lowestPointOf(sql`s.keepa_minutes`, sql`s.keepa_values`)}
            from family
            where s.product_id=family.id and s.source='keepa' and s.metric=${metric}
                and s.lowest_point is null
            returning s.lowest_point
        )
        select min(point) best from (
            select lowest_point point from filled
            union all
            select s.lowest_point from product_history_series s join family on s.product_id=family.id
            where s.source='keepa' and s.metric=${metric} and s.lowest_point is not null
        ) points
        where cardinality(point)=2`);
    const best = row?.best;
    return best && best.length === 2 ? ([best[0], best[1]] as const) : null;
};

export const readProductHistorySeries = async ({
    marketplaceId,
    asin,
    source,
    metric,
    categoryId,
}: {
    marketplaceId: string;
    asin: string;
    source: string;
    metric: string;
    categoryId?: number;
}): Promise<KeepaHistorySeries[]> => {
    const conditions: SQL[] = [
        eq(products.marketplaceId, marketplaceId),
        eq(products.asin, asin),
        eq(productHistorySeries.source, source),
        eq(productHistorySeries.metric, metric),
    ];
    if (typeof categoryId === 'number') {
        conditions.push(eq(productHistorySeries.categoryId, categoryId));
    }

    const rows = await db
        .select({
            metric: productHistorySeries.metric,
            categoryId: productHistorySeries.categoryId,
            keepaMinutes: productHistorySeries.keepaMinutes,
            values: productHistorySeries.keepaValues,
        })
        .from(productHistorySeries)
        .innerJoin(products, eq(products.id, productHistorySeries.productId))
        .where(and(...conditions));
    return rows;
};

export const countProductHistoryPoints = async (productId: string, source: string) => {
    const rows = await db
        .select({
            metric: productHistorySeries.metric,
            count: sql<number>`sum(cardinality(${productHistorySeries.keepaMinutes}))::int`,
        })
        .from(productHistorySeries)
        .where(
            and(
                eq(productHistorySeries.productId, productId),
                eq(productHistorySeries.source, source)
            )
        )
        .groupBy(productHistorySeries.metric);
    return Object.fromEntries(rows.map(row => [row.metric, row.count])) as Record<string, number>;
};

const mergedSeriesColumn = (column: 'm' | 'v', prefer: SeriesMergePrecedence) =>
    sql.raw(`(
        select array_agg(merged.${column} order by merged.m)
        from ${mergedPoints(prefer)} as merged
    )`);

const mergedPoints = (prefer: SeriesMergePrecedence) => {
    const incomingRank = prefer === 'incoming' ? 0 : 1;
    return `(
            select distinct on (candidate.m) candidate.m, candidate.v
            from (
                select incoming.m, incoming.v, ${incomingRank} as rank
                from unnest(excluded.keepa_minutes, excluded.keepa_values) as incoming(m, v)
                union all
                select stored.m, stored.v, ${1 - incomingRank} as rank
                from unnest(
                    product_history_series.keepa_minutes,
                    product_history_series.keepa_values
                ) as stored(m, v)
            ) as candidate
            order by candidate.m, candidate.rank
        )`;
};

const lowestPointOf = (minutes: SQL, values: SQL) => sql`(
    select coalesce(min(array[h.v, h.m]) filter (where h.v >= 0), '{}'::int[])
    from unnest(${minutes}, ${values}) h(m, v)
)`;
