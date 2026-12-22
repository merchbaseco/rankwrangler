import { type SQL, sql } from 'drizzle-orm';
import type { StoredProductSearchInput } from '@/api/product-search-input';
import { db } from './index';
import { products } from './product-schema';
import { MERCH_ROOT_CATEGORY_ID } from './sales-curve-observations';
import type { SalesCurveShape } from '@/services/sales-curve-fit';

const US_MARKETPLACE_ID = 'ATVPDKIKX0DER';

export const estimatedMonthlySalesColumn = (curve: SalesCurveShape | null): SQL<number | null> => {
    if (!curve) return sql<number | null>`null::integer`;
    const rank = sql`coalesce(${column('rootCategoryBsr')}, ${column('keepaBsrAverage30')})::float8`;
    const [first, second] = curve.knots;
    const [atFirst, atSecond] = curve.logSalesAtKnots;
    const middleSlope = (atSecond - atFirst) / Math.log(second / first);
    const segment = (at: number, slope: number, knot: number) =>
        sql`${at}::float8 + ${slope}::float8 * ln(${rank} / ${knot}::float8)`;
    const head = segment(atFirst, curve.headSlope, first);
    const tail = segment(atSecond, curve.tailSlope, second);
    const logSales = sql`(case when ${rank} < ${first}::float8 then ${head}
        when ${rank} > ${second}::float8 then ${tail}
        else ${segment(atFirst, middleSlope, first)} end)`;
    const exponent = sql`least(${MAX_EXPONENT}::float8, ${logSales})`;
    // WARNING: floor(x + 0.5) matches Math.round; Postgres round() on float8 rounds halves to even
    return sql<number | null>`(case when ${rank} > 0
            and ${column('rootCategoryId')} = ${MERCH_ROOT_CATEGORY_ID}
        then greatest(1, floor(exp(${exponent}) + 0.5))::integer end)`;
};

export const monthlySalesSortColumn = (estimate: SQL<number | null>): SQL<number | null> =>
    sql<number | null>`greatest(${estimate}, ${column('keepaMonthlySold')})`;

export const keywordPositionColumn = (
    input: Pick<StoredProductSearchInput, 'term' | 'marketplaceId'>
): SQL<number | null> => {
    if (!input.term || input.marketplaceId !== US_MARKETPLACE_ID) {
        return sql<number | null>`null::integer`;
    }
    return sql<number | null>`(
        select res.source_position from catalog_search_results res
        where res.product_id = ${column('id')} and res.run_id = (
            ${headRuns(input.term)} order by run.created_at desc, run.id desc limit 1
        )
        order by res.source_position limit 1
    )`;
};

export const hasKeywordHeadRun = async (term: string) => {
    const [row] = await db.execute<{ found: boolean }>(
        sql`select exists (${headRuns(term)}) found`
    );
    return row?.found === true;
};

export const normalizeKeywordTerm = (term: string) =>
    term.trim().replace(/\s+/g, ' ').toLowerCase();

export const relevanceColumn = (position: SQL<number | null>, textRank: SQL<number>): SQL<number> =>
    sql<number>`(coalesce(${PLACEMENT_TIERS} - ${position}, 0) + ${textRank})::float8`;

const headRuns = (term: string) => sql`
    select run.id from catalog_search_runs run
    join catalog_queries query on query.id = run.query_id
    where query.source = 'keepa' and query.marketplace_id = ${US_MARKETPLACE_ID}
        and query.normalized_term = ${normalizeKeywordTerm(term)} and run.page = 0`;

const MAX_EXPONENT = 50;
const PLACEMENT_TIERS = 1000;

// WARNING: Drizzle renders bare columns in single-table selects, so subqueries bind them to their own tables
const column = (
    name: 'id' | 'keepaBsrAverage30' | 'rootCategoryBsr' | 'rootCategoryId' | 'keepaMonthlySold'
) =>
    sql`${products}.${sql.identifier(products[name].name)}`;
