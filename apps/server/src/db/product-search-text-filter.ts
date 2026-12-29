import { and, eq, or, type SQL, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import type { ProductCatalogFilterInput } from '@/api/product-search-input';
import { createSwrCache } from '@/utils/swr-cache';
import { db } from './index';
import { products } from './product-schema';
import { productSearchDocument, titleVector } from './product-search-document';

export const asinPattern = /^[A-Z0-9]{10}$/i;

export const TEXT_LOOKUP_LIMIT = 10_000;

export type ProductTextForm = 'lookup' | 'row' | 'rankPage' | 'sample';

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
        conditions.push(
            form === 'lookup' ? lookupMatch(input, match) : rowMatch(input, match, form)
        );
    }
    for (const word of input.excludeWords) {
        const excluded = sql`${title} @@ plainto_tsquery('simple', ${word})`;
        conditions.push(sql`not (${titleMatch(word, excluded, form)})`);
    }
    return { where: and(...conditions), relevance };
};

const textEstimates = createSwrCache<number>({ freshMs: 1000, staleMs: 0, maxEntries: 200 });

const titleEstimates = createSwrCache<number>({ freshMs: 1000, staleMs: 0, maxEntries: 200 });

const estimateQueryMatches = async (tx: Pick<typeof db, 'execute'>, vector: SQL, term: string) => {
    const [plan] = await tx.execute<{ 'QUERY PLAN': [{ Plan: { 'Plan Rows': number } }] }>(sql`
        explain (format json) select 1 from ${products}
        where ${vector} @@ plainto_tsquery('simple', ${term})`);
    return Math.round(plan?.['QUERY PLAN']?.[0]?.Plan?.['Plan Rows'] ?? 0);
};

export const estimateTitleMatches = (tx: Pick<typeof db, 'execute'>, term: string) =>
    titleEstimates(term, () => estimateQueryMatches(tx, titleVector(products.title), term));

export const chooseTextForm = async (input: ProductCatalogFilterInput) => {
    const { term } = input;
    if (!term) return 'lookup';
    const matches = await textEstimates(term, () =>
        estimateQueryMatches(db, productSearchDocument(products), term)
    );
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

const titleMatch = (term: string, match: SQL, form: ProductTextForm) => {
    if (form !== 'sample' || !/^[a-z0-9]+(?: +[a-z0-9]+)*$/i.test(term)) return match;
    const longest = term.split(/ +/).reduce((a, b) => (a.length >= b.length ? a : b));
    const title = sql`(case
        when getdatabaseencoding() = 'UTF8'
            and lower('ABCDEFGHIJKLMNOPQRSTUVWXYZ') = 'abcdefghijklmnopqrstuvwxyz'
            and octet_length(${products.title}) = char_length(${products.title})
        then lower(${products.title} collate "C")
        else lower(coalesce(${products.title}, '')) end)`;
    const contains = sql`strpos(${title}, lower(${longest})) > 0`;
    if (!/^[a-z]+$/i.test(term)) return sql`(${contains} and ${match})`;

    // WARNING: Postgres skips words inside markup and long tokens. Only short, isolated words and T-shirt style compounds are safe here.
    const padded = sql`(' ' || ${title} || ' ')`;
    const word = sql`lower(${term})`;
    const isolated = sql`(strpos(${padded}, ' ' || ${word} || ' ') > 0
        or strpos(${padded}, ' t-' || ${word} || ' ') > 0)`;
    return sql`(${contains} and (case
        when octet_length(${products.title}) < 2000 and strpos(${products.title}, '<') = 0
            and ${isolated} then true
        else ${match} end))`;
};

const rowMatch = (input: ProductCatalogFilterInput, query: SQL, form: ProductTextForm) => {
    const term = input.term?.toUpperCase() ?? '';
    const textMatch = titleMatch(
        input.term ?? '',
        sql`${titleVector(products.title)} @@ ${query}`,
        form
    );
    return asinPattern.test(term) ? sql`(${or(textMatch, eq(products.asin, term))})` : textMatch;
};
