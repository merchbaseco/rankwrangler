import { sql } from 'drizzle-orm';
import type {
    ProductCatalogFilterInput,
    ProductSearchFacetsInput,
} from '@/api/product-search-input';
import { createSwrCache } from '@/utils/swr-cache';
import { db } from './index';
import { products } from './product-schema';
import { productSearchFilters } from './product-search-filters';
import { mainRank } from './product-search-history-sql';
import { chooseTextForm } from './product-search-text-filter';

export const EXACT_SCOPE_ROWS = 20_000;
export const SAMPLE_SCOPE_PAGES = 4_000;
const SAMPLE_SEED = 17;
const WARM_HISTORY_IDS = 4_000;

export type ProductScope = 'all' | 'sample';

const planScope = async (
    input: ProductSearchFacetsInput,
    now: Date,
    filter: 'base' | 'where'
): Promise<ProductScope> => {
    const text = await chooseTextForm(input);
    if (text === 'row') return 'sample';
    const where = productSearchFilters(input, now, text)[filter];
    const [row] = await db.execute<{ 'QUERY PLAN': [{ Plan: PlanNode }] }>(
        sql`explain (format json) select 1 from ${products} where ${where ?? sql`true`}`
    );
    const root = row?.['QUERY PLAN']?.[0]?.Plan;
    if ((root?.['Plan Rows'] ?? 0) > EXACT_SCOPE_ROWS) return 'sample';
    if (root && !scansProducts(root)) return 'all';
    return (await largeTable('products', isLargeTable)) ? 'sample' : 'all';
};

export const hasGridFilters = (
    input: Pick<ProductSearchFacetsInput, 'tiers' | 'published' | 'niche'>
) => input.tiers.length > 0 || input.published !== 'any' || input.niche !== 'any';

export const createScopeReader = (plan = planScope) => {
    const shared = createSwrCache<ProductScope>({ freshMs: 1000, staleMs: 0, maxEntries: 200 });
    return (input: ProductSearchFacetsInput, now: Date, filter: 'base' | 'where') => {
        const { tiers, published, niche, ...base } = input;
        const narrowed = filter === 'where' && hasGridFilters(input);
        const day = published === 'any' ? null : now.toISOString().slice(0, 10);
        const key = narrowed ? [base, tiers, published, day, niche] : [base];
        return shared(JSON.stringify(key), () => plan(input, now, narrowed ? 'where' : 'base'));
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
    'Relation Name'?: string;
    'Plan Rows': number;
    Plans?: PlanNode[];
}

const scansProducts = (node: PlanNode): boolean =>
    (node['Node Type'] === 'Seq Scan' && node['Relation Name'] === 'products') ||
    (node.Plans ?? []).some(scansProducts);
