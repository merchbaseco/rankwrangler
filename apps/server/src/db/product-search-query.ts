import { and, type SQL, sql } from 'drizzle-orm';
import type { StoredProductSearchInput } from '@/api/product-search-input';
import { bsrTierKeys, bsrTierRange } from '@/services/bsr-tiers';
import { products } from './product-schema';
import { salesTitles, topTitles } from './product-search-tiers';

const PROBE_ROWS = 6_000;
type RankCursor = { id: string; value: string | null } | null;

const rankStart = (input: StoredProductSearchInput, cursor: RankCursor) => {
    const tiers = input.tiers ?? [];
    const active = tiers.length > 0 && tiers.length < bsrTierKeys.length;
    const tierMin = active ? Math.min(...tiers.map(tier => bsrTierRange(tier).min)) : 0;
    const start = Math.max(input.salesRank?.min ?? 0, tierMin, Number(cursor?.value ?? 0));
    const includeLow =
        active && tiers.includes('slow') && !input.salesRank?.min && Number(cursor?.value ?? 0) <= 0;
    return { start, includeLow };
};

export const rankProbe = async (
    input: StoredProductSearchInput,
    cursor: RankCursor,
    need: number,
    estimate: (term: string) => Promise<number>
) => {
    if (!input.term || need > PROBE_ROWS || input.brands.length || input.facets.length) return;
    const { start, includeLow } = rankStart(input, cursor);
    if (cursor?.value !== null && start < 100_000) return;
    const dated = (input.published && input.published !== 'any') || input.firstAvailableAt;
    if ((await estimate(input.term)) < (dated ? 100_000 : 25_000)) return;

    const bsr = products.rootCategoryBsr;
    const id = products.id;
    const lower = cursor?.value === null
        ? sql`${bsr} is null and ${id} > ${cursor.id}`
        : cursor && Number(cursor.value) === start
          ? sql`(${bsr}, ${id}) > (${start}::integer, ${cursor.id}::uuid)`
          : sql`${bsr} >= ${start}`;
    const market = sql`${products.marketplaceId} = ${input.marketplaceId}`;
    const bound = sql`order by root_category_bsr asc nulls last, id limit ${sql.raw(String(PROBE_ROWS))}`;
    const scan = (range: SQL) => sql`(select * from ${products} where ${market} and ${range} ${bound})`;
    // WARNING: Slow includes nonpositive ranks. The final limit keeps the combined probe a prefix.
    if (includeLow && cursor?.value !== null)
        return sql`${scan(sql`${bsr} <= 0`)} union all ${scan(lower)} ${bound}`;
    return scan(lower);
};

export const probedPageIds = (probe: SQL, where: SQL | undefined, size: number, offset: number) => {
    const order = sql`${products.rootCategoryBsr} asc nulls last, ${products.id}`;
    const fallback = rankPageIds(where, size, offset);
    return sql`
        with rank_probe as materialized (
            select ${products.id}, ${products.rootCategoryBsr} from (${probe}) ${products}
            where ${where ?? sql`true`} order by ${order} limit ${size + 1 + offset}
        )
        select unnest(case when (select count(*) from rank_probe) = ${size + 1 + offset}
            then array(select id from rank_probe order by root_category_bsr asc nulls last, id offset ${offset})
            else array(${fallback}) end)`;
};

export const rankPageIds = (where: SQL | undefined, size: number, offset: number) => {
    const need = size + 1 + offset;
    const order = sql`sort_key asc nulls last, id asc`;
    const columns = sql`${products.id} id, ${products.rootCategoryBsr} sort_key`;
    // WARNING: OFFSET 0 keeps the two widest rank ranges from pulling in the full title index.
    return sql`
        with top_ranked as materialized (
            select ${columns} from ${products}
            where ${and(where, topTitles(products))}
                and ${products.rootCategoryBsr} < 50000
            order by ${order} limit ${need}
        ),
        next_ranked as materialized (
            select ${columns} from ${products}
            where (select count(*) from top_ranked) < ${need}
                and ${and(where, salesTitles(products))}
                and ${products.rootCategoryBsr} >= 50000 and ${products.rootCategoryBsr} < 100000
            order by ${order} limit ${need}
        ),
        upper_middle as materialized (
            select ${columns} from ${products}
            where ((select count(*) from top_ranked) + (select count(*) from next_ranked)) < ${need}
                and ${and(where, salesTitles(products))}
                and ${products.rootCategoryBsr} >= 100000 and ${products.rootCategoryBsr} < 400000
            order by ${order} limit ${need}
        ),
        middle_ranked as materialized (
            select id, sort_key from (
                select ${columns} from ${products}
                where ((select count(*) from top_ranked) + (select count(*) from next_ranked)
                    + (select count(*) from upper_middle)) < ${need}
                    and ${and(where, salesTitles(products))} offset 0
            ) candidates
            where sort_key >= 400000 and sort_key < 1000000
            order by ${order} limit ${need}
        ),
        remaining as (
            select id, sort_key from (
                select ${columns} from ${products}
                where ((select count(*) from top_ranked) + (select count(*) from next_ranked)
                    + (select count(*) from upper_middle) + (select count(*) from middle_ranked)) < ${need}
                    and ${where ?? sql`true`} offset 0
            ) candidates
            where sort_key >= 1000000 or sort_key is null
            order by ${order} limit ${need}
        )
        select id from (
            select * from top_ranked
            union all select * from next_ranked
            union all select * from upper_middle
            union all select * from middle_ranked
            union all select * from remaining
        ) banded
        order by ${order} limit ${size + 1} offset ${offset}`;
};
