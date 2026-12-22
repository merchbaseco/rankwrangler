import { type SQL, sql } from 'drizzle-orm';
import type { ProductCatalogFilterInput } from '@/api/product-search-input';
import { db } from './index';
import { products } from './product-schema';
import { productSearchFilters } from './product-search-filters';
import { chooseTextForm } from './product-search-text-filter';

export const EXACT_SCOPE_ROWS = 20_000;
export const SAMPLE_SCOPE_PAGES = 4_000;
const SAMPLE_SEED = 17;

export type ProductScope = 'all' | 'sample';

export const chooseProductScope = async (
    input: ProductCatalogFilterInput,
    now: Date,
    filter: 'base' | 'where'
): Promise<ProductScope> => {
    const text = await chooseTextForm(input);
    if (text === 'row') return 'sample';
    const plan = await planProductRead(productSearchFilters(input, now, text)[filter]);
    return !plan.scansTable && plan.rows <= EXACT_SCOPE_ROWS ? 'all' : 'sample';
};

export const scopeFilters = (input: ProductCatalogFilterInput, now: Date, scope: ProductScope) =>
    productSearchFilters(input, now, scope === 'sample' ? 'row' : 'lookup');

export const scopeSource = (scope: ProductScope) =>
    scope === 'all'
        ? sql`${products}`
        : sql`${products} tablesample system ((${samplePercent})) repeatable (${sql.raw(String(SAMPLE_SEED))})`;

export const scopeLimit = (scope: ProductScope) =>
    scope === 'all' ? sql`limit ${sql.raw(String(EXACT_SCOPE_ROWS + 1))}` : sql``;

export const samplePercent = sql`select least(100, 100.0 * ${sql.raw(String(SAMPLE_SCOPE_PAGES))}
    / greatest(relpages, 1))::float8 from pg_class where oid = 'products'::regclass`;

export const planProductRead = async (where: SQL | undefined) => {
    const [[row], [table]] = await Promise.all([
        db.execute<{ 'QUERY PLAN': [{ Plan: PlanNode }] }>(
            sql`explain (format json) select 1 from ${products} where ${where ?? sql`true`}`
        ),
        db.execute<{ rows: number }>(
            sql`select reltuples::float8 "rows" from pg_class where oid = 'products'::regclass`
        ),
    ]);
    const root = row?.['QUERY PLAN']?.[0]?.Plan;
    return {
        rows: Math.round(root?.['Plan Rows'] ?? 0),
        scansTable: Number(table?.rows ?? 0) > SMALL_TABLE_ROWS && (!root || scansProducts(root)),
    };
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
