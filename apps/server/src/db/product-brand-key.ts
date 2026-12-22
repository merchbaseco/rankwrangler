import { type SQLWrapper, sql } from 'drizzle-orm';

// WARNING: must match the products_marketplace_brand_key_idx expression exactly, or brand reads lose the index
export const productBrandKey = (column: SQLWrapper) =>
    sql`lower(btrim(regexp_replace(${column}, '[[:space:]]+', ' ', 'g')))`;
