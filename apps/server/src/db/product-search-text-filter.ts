import { and, eq, or, type SQL, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import type { ProductCatalogFilterInput } from '@/api/product-search-input';
import { createSwrCache } from '@/utils/swr-cache';
import { db } from './index';
import { products } from './product-schema';
import { productSearchDocument, titleVector } from './product-search-document';

const asinPattern = /^[A-Z0-9]{10}$/i;

export const TEXT_LOOKUP_LIMIT = 10_000;

export type ProductTextForm = 'lookup' | 'row' | 'rankPage';

export const productSearchTextFilter = (
    input: ProductCatalogFilterInput,
    form: ProductTextForm = 'lookup'
) => {
    const title = titleVector(products.title);
    const query = input.term ? sql`plainto_tsquery('simple', ${input.term})` : null;
    const relevance = query
        ? sql<number>`ts_rank(${title}, ${query}, 32)::float8`
        : sql<number>`0::float8`;
    const conditions: Array<SQL | undefined> = [];
    if (query) {
        // WARNING: After ANALYZE, whole-catalog term frequencies can overwhelm partial rank index estimates. Plan the keyword as a scalar subquery.
        const match = form === 'rankPage' ? sql`(select ${query})` : query;
        conditions.push(form === 'lookup' ? lookupMatch(input, match) : rowMatch(input, match));
    }
    for (const word of input.excludeWords) {
        conditions.push(sql`not (${title} @@ plainto_tsquery('simple', ${word}))`);
    }
    return { where: and(...conditions), relevance };
};

const textEstimates = createSwrCache<number>({ freshMs: 1000, staleMs: 0, maxEntries: 200 });

const estimateTextMatches = async (term: string) => {
    const [plan] = await db.execute<{ 'QUERY PLAN': [{ Plan: { 'Plan Rows': number } }] }>(sql`
        explain (format json) select 1 from ${products}
        where ${productSearchDocument(products)} @@ plainto_tsquery('simple', ${term})`);
    return Math.round(plan?.['QUERY PLAN']?.[0]?.Plan?.['Plan Rows'] ?? 0);
};

export const chooseTextForm = async (input: ProductCatalogFilterInput) => {
    const { term } = input;
    if (!term) return 'lookup';
    const matches = await textEstimates(term, () => estimateTextMatches(term));
    return matches > TEXT_LOOKUP_LIMIT ? 'row' : 'lookup';
};

const lookupMatch = (input: ProductCatalogFilterInput, query: SQL) => {
    const lexical = alias(products, 'lexical');
    const term = input.term?.toUpperCase() ?? '';
    const asin = asinPattern.test(term);
    const titleMatch = sql`${titleVector(lexical.title)} @@ ${query}`;
    return sql`${products.id} in (
            select ${lexical.id} from ${products} as lexical
            where ${eq(lexical.marketplaceId, input.marketplaceId)}
                and ${asin ? or(titleMatch, eq(lexical.asin, term)) : titleMatch}
        )`;
};

const rowMatch = (input: ProductCatalogFilterInput, query: SQL) => {
    const term = input.term?.toUpperCase() ?? '';
    const textMatch = sql`${titleVector(products.title)} @@ ${query}`;
    return asinPattern.test(term) ? sql`(${or(textMatch, eq(products.asin, term))})` : textMatch;
};
