import { and, type SQL, sql } from 'drizzle-orm';
import { products } from './product-schema';
import { salesTitles, topTitles } from './product-search-tiers';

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
