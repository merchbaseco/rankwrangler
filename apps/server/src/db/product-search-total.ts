import { sql } from 'drizzle-orm';
import type { ProductCatalogFilterInput } from '@/api/product-search-input';
import { db } from './index';
import { productSearchFilters } from './product-search-filters';
import { planProductRead } from './product-search-scope';
import { chooseTextForm } from './product-search-text-filter';

export const EXACT_TOTAL_LIMIT = 10_000;
const BROAD_MATCH_ROWS = 100_000;

export const countStoredProducts = async (input: ProductCatalogFilterInput, now = new Date()) => {
    const { where } = productSearchFilters(input, now, await chooseTextForm(input));
    const plan = await planProductRead(where);
    if (plan.scansTable && plan.rows < BROAD_MATCH_ROWS) {
        return { total: plan.rows, totalIsEstimate: true };
    }
    const [bounded] = await db.execute<{ total: number }>(sql`
        select count(*)::int total from (
            select 1 from products where ${where ?? sql`true`} limit ${EXACT_TOTAL_LIMIT + 1}
        ) bounded`);
    if ((bounded?.total ?? 0) <= EXACT_TOTAL_LIMIT) {
        return { total: bounded?.total ?? 0, totalIsEstimate: false };
    }
    return { total: Math.max(plan.rows, EXACT_TOTAL_LIMIT + 1), totalIsEstimate: true };
};
