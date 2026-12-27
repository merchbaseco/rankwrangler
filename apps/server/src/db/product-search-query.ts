import { and, type SQL, sql } from 'drizzle-orm';
import type { StoredProductSearchInput } from '@/api/product-search-input';
import { bsrTierKeys, bsrTierRange } from '@/services/bsr-tiers';
import { products } from './product-schema';
import { salesTitles, topTitles } from './product-search-tiers';

const PROBE_ROWS = 6_000;
const DENSE_TITLE_ROWS = 250_000;
const RANKS_PER_RESULT = 2_000;
const MAX_WINDOW = 600_000;
type RankCursor = { id: string; value: string | null } | null;

export const firstRankTerm = (input: StoredProductSearchInput, cursor: RankCursor, offset: number) => {
    if (cursor || offset || input.tiers?.length || input.salesRank) return;
    if (input.brands.length || input.facets.length) return;
    return input.term;
};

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
    const matches = await estimate(input.term);
    if (matches < 25_000) return;
    if (cursor?.value !== null && matches < DENSE_TITLE_ROWS)
        return rankWindows(input, { start, includeLow, matches, need });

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
        return [sql`${scan(sql`${bsr} <= 0`)} union all ${scan(lower)} ${bound}`];
    return [scan(lower)];
};

// WARNING: An inner LIMIT prevents Postgres from intersecting the title and rank indexes.
const rankWindows = (
    input: StoredProductSearchInput,
    { start, includeLow, matches, need }: ReturnType<typeof rankStart> & { matches: number; need: number }
) => {
    const sparse = start < 1_000_000 || input.published === 'last60d' || matches < 100_000;
    const width = Math.min(MAX_WINDOW, Math.max(sparse ? 300_000 : 100_000, (need - 1) * RANKS_PER_RESULT));
    const market = sql`${products.marketplaceId} = ${input.marketplaceId}`;
    const bsr = products.rootCategoryBsr;
    const low = includeLow
        ? sql`select * from ${products} where ${market} and ${bsr} <= 0 union all`
        : sql``;
    const window = (span: number) => {
        const end = Math.min(2_147_483_647, start + span - 1);
        const range = sql`${bsr} between ${start} and ${end}`;
        const partial = end < 1_000_000 ? sql`and ${bsr} < 1000000 and ${salesTitles(products)}` : sql``;
        return sql`${low} select * from ${products} where ${market} and ${range} ${partial}`;
    };
    if (need > 101 || input.published === 'last60d') return [window(width)];
    const first = Math.max(matches < 100_000 ? 60_000 : 35_000, (need - 1) * 700);
    return [window(first), window(width)];
};

export const probedPageIds = (probes: SQL[], where: SQL | undefined, size: number, offset: number) => {
    const order = sql`${products.rootCategoryBsr} asc nulls last, ${products.id}`;
    return probes.reduceRight((fallback, probe) => sql`
        with rank_probe as materialized (
            select ${products.id}, ${products.rootCategoryBsr} from (${probe}) ${products}
            where ${where ?? sql`true`} order by ${order} limit ${size + 1 + offset}
        )
        select unnest(case when (select count(*) from rank_probe) = ${size + 1 + offset}
            then array(select id from rank_probe order by root_category_bsr asc nulls last, id offset ${offset})
            else array(${fallback}) end)`, rankPageIds(where, size, offset));
};

export const rankPageIds = (where: SQL | undefined, size: number, offset: number, sparse = false) => {
    const need = size + 1 + offset;
    const order = sql`sort_key asc nulls last, id asc`;
    const columns = sql`${products.id} id, ${products.rootCategoryBsr} sort_key`;
    const bsr = products.rootCategoryBsr;
    const ranges = sparse ? [] : [50_000, 100_000, 150_000, 400_000, 500_000];
    const bands: SQL[] = [];
    const names: ReturnType<typeof sql.identifier>[] = [];
    const addBand = (predicate: SQL | undefined, outerFilter?: SQL) => {
        const counts = names.map(name => sql`(select count(*) from ${name})`);
        const guard = counts.length ? sql`(${sql.join(counts, sql` + `)}) < ${need}` : undefined;
        const query = sql`select ${columns} from ${products} where ${and(guard, predicate)}`;
        // WARNING: OFFSET 0 keeps the two widest rank ranges from pulling in the full title index.
        const rows = outerFilter
            ? sql`select id, sort_key from (${query} offset 0) candidates where ${outerFilter}`
            : query;
        const name = sql.identifier(`rank_band_${bands.length}`);
        names.push(name);
        bands.push(sql`${name} as materialized (${rows} order by ${order} limit ${need})`);
    };

    let lower: SQL | undefined;
    for (const stop of ranges) {
        const titles = lower ? salesTitles(products) : topTitles(products);
        const limit = sql.raw(String(stop));
        addBand(and(where, titles, lower, sql`${bsr} < ${limit}`));
        lower = sql`${bsr} >= ${limit}`;
    }
    const lastStop = ranges.at(-1);
    const remaining = lastStop ? sql`sort_key >= ${sql.raw(String(lastStop))} and` : sql``;
    addBand(and(where, salesTitles(products)), sql`${remaining} sort_key < 1000000`);
    addBand(where, sql`sort_key >= 1000000 or sort_key is null`);
    const union = sql.join(names.map(name => sql`select * from ${name}`), sql` union all `);
    return sql`with ${sql.join(bands, sql`, `)}
        select id from (${union}) banded order by ${order} limit ${size + 1} offset ${offset}`;
};
