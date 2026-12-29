import { type SQL, sql } from 'drizzle-orm';
import type {
    ProductCatalogFilterInput,
    ProductSearchFacetsInput,
} from '@/api/product-search-input';
import { createSwrCache } from '@/utils/swr-cache';
import { db } from './index';
import { products } from './product-schema';
import { productSearchDocument } from './product-search-document';
import { productSearchFilters } from './product-search-filters';
import { mainRank } from './product-search-history-sql';
import { chooseTextForm, TEXT_LOOKUP_LIMIT } from './product-search-text-filter';

export const EXACT_SCOPE_ROWS = 20_000;
export const SAMPLE_SCOPE_PAGES = 4_000;
const SAMPLE_SEED = 17;
const WARM_HISTORY_IDS = 4_000;

export type ProductScope = 'all' | 'sample';

type Scopes = { base: ProductScope; where: ProductScope };

const explain = async (query: SQL) => {
    const [row] = await db.execute<{ 'QUERY PLAN': [{ Plan: PlanNode }] }>(
        sql`explain (format json) ${query}`
    );
    return row?.['QUERY PLAN']?.[0]?.Plan;
};

const scopeFor = async (root: PlanNode | undefined): Promise<ProductScope> => {
    if ((root?.['Plan Rows'] ?? 0) > EXACT_SCOPE_ROWS) return 'sample';
    if (root && !scansProducts(root)) return 'all';
    return (await largeTable('products', isLargeTable)) ? 'sample' : 'all';
};

const planScopes = async (input: ProductSearchFacetsInput, now: Date): Promise<Scopes> => {
    const { base, where } = productSearchFilters(input, now, 'lookup');
    const lookup = (condition?: SQL) => sql`select 1 from ${products} where ${condition ?? sql`true`}`;
    const narrowed = hasGridFilters(input);
    const queries = [lookup(base)];
    if (narrowed) queries.push(lookup(where));
    if (input.term) queries.push(sql`select 1 from ${products}
        where ${productSearchDocument(products)} @@ plainto_tsquery('simple', ${input.term})`);
    if (queries.length === 1) {
        const scope = await scopeFor(await explain(queries[0]));
        return { base: scope, where: scope };
    }

    // WARNING: EXPLAIN only. Each array exposes an independent plan without fetching any matches.
    const columns = queries.map(query => sql`array(${query})`);
    const parts = (await explain(sql`select ${sql.join(columns, sql`, `)}`))?.Plans;
    const grouped = parts?.length === queries.length &&
        parts.every(p => p['Parent Relationship'] === 'InitPlan');
    const broad = grouped
        ? (parts.at(-1)?.['Plan Rows'] ?? 0) > TEXT_LOOKUP_LIMIT
        : (await chooseTextForm(input)) === 'row';
    if (input.term && broad) return { base: 'sample', where: 'sample' };
    const scope = (i: number) => grouped ? scopeFor(parts[i]) : explain(queries[i]).then(scopeFor);
    const sidebar = await scope(0);
    return { base: sidebar, where: narrowed ? await scope(1) : sidebar };
};

export const hasGridFilters = (
    input: Pick<ProductSearchFacetsInput, 'tiers' | 'published' | 'niche'>
) => input.tiers.length > 0 || input.published !== 'any' || input.niche !== 'any';

export const createScopeReader = (plan = planScopes) => {
    const shared = createSwrCache<Scopes>({ freshMs: 1000, staleMs: 0, maxEntries: 200 });
    return async (input: ProductSearchFacetsInput, now: Date, filter: keyof Scopes) => {
        const { tiers, published, niche, ...base } = input;
        const day = published === 'any' ? null : now.toISOString().slice(0, 10);
        const sidebar = JSON.stringify([base]);
        const chart = hasGridFilters(input) ? JSON.stringify([base, tiers, published, day, niche]) : sidebar;
        const key = filter === 'where' ? chart : sidebar;
        const scopes = await shared(key, () => {
            const pair = plan(input, now);
            if (chart !== sidebar) void shared(key === chart ? sidebar : chart, () => pair);
            return pair;
        });
        return key === sidebar ? scopes.base : scopes.where;
    };
};

export const chooseProductScope = createScopeReader();

export const scopeFilters = (input: ProductCatalogFilterInput, now: Date, scope: ProductScope) =>
    scope === 'sample'
        ? productSearchFilters(input, now, 'sample', 'array')
        : productSearchFilters(input, now, 'lookup');

export const scopeSource = (scope: ProductScope) =>
    scope === 'all'
        ? sql`${products}`
        : sql`${products} tablesample system ((${samplePercent})) repeatable (${sql.raw(String(SAMPLE_SEED))})`;

export const scopeLimit = (scope: ProductScope) =>
    scope === 'all' ? sql`limit ${sql.raw(String(EXACT_SCOPE_ROWS + 1))}` : sql``;

export const samplePercent = sql`select least(100, 100.0 * ${sql.raw(String(SAMPLE_SCOPE_PAGES))}
    / greatest(relpages, 1))::float8 from pg_class where oid = 'products'::regclass`;

// WARNING: TABLESAMPLE alone can recycle a small buffer ring. The TID scan keeps the sampled pages hot without caching rows.
export const warmProductSamplePages = async () => {
    if (!(await largeTable('products', isLargeTable))) return;
    await db.transaction(async tx => {
        await tx.execute(sql`set local statement_timeout = '5s'`);
        await tx.execute(sql`
            select sum(cardinality(s.keepa_minutes) + cardinality(s.keepa_values))
            from product_history_series s
            where ${mainRank} and s.product_id = any(array(
                select id from ${products}
                where ctid = any(array(select ctid from ${scopeSource('sample')} limit 100000))
                order by id limit ${sql.raw(String(WARM_HISTORY_IDS))}
            ))
        `);
    });
};

const largeTable = createSwrCache<boolean>({ freshMs: 60_000, staleMs: 0, maxEntries: 1 });
const isLargeTable = async () => {
    const [table] = await db.execute<{ rows: number }>(
        sql`select reltuples::float8 "rows" from pg_class where oid = 'products'::regclass`
    );
    return Number(table?.rows ?? 0) > SMALL_TABLE_ROWS;
};

const SMALL_TABLE_ROWS = 100_000;

interface PlanNode {
    'Node Type': string;
    'Parent Relationship'?: string;
    'Relation Name'?: string;
    'Plan Rows': number;
    Plans?: PlanNode[];
}

const scansProducts = (node: PlanNode): boolean =>
    (node['Node Type'] === 'Seq Scan' && node['Relation Name'] === 'products') ||
    (node.Plans ?? []).some(scansProducts);
