import { and, eq, gte, inArray, lte, type SQL, type SQLWrapper, sql } from 'drizzle-orm';
import type { ProductCatalogFilterInput, ProductSearchInput } from '@/api/product-search-input';
import { officialBrands } from './official-brand-schema';
import { products } from './product-schema';
import { productBrandKey } from './product-brand-key';
import { productGridPredicates } from './product-search-grid';
import { productSearchUpdatedAt } from './product-search-sort';
import { type ProductTextForm, productSearchTextFilter } from './product-search-text-filter';

export const productSearchFilters = (
    input: ProductCatalogFilterInput,
    now = new Date(),
    textForm: ProductTextForm = 'lookup',
    officialBrandFilter: 'antiJoin' | 'array' = 'antiJoin'
) => {
    const text = productSearchTextFilter(input, textForm);
    const conditions: Array<SQL | undefined> = [
        text.where,
        eq(products.marketplaceId, input.marketplaceId),
    ];
    if (input.isMerchListing !== 'all') {
        conditions.push(eq(products.isMerchListing, input.isMerchListing));
    }
    if (input.amazonListingStatus !== 'all') {
        conditions.push(eq(products.amazonListingStatus, input.amazonListingStatus));
    }
    if (input.brands.length) {
        conditions.push(
            sql`${productBrandKey(products.brand)} in (${sql.join(
                input.brands.map(brand => productBrandKey(sql`${brand}`)),
                sql`, `
            )})`
        );
    }
    if (input.excludeBrands.length) {
        conditions.push(
            sql`(${products.brand} is null or ${productBrandKey(products.brand)} not in (${sql.join(
                input.excludeBrands.map(brand => productBrandKey(sql`${brand}`)),
                sql`, `
            )}))`
        );
    }
    if (!input.includeOfficialBrands) {
        conditions.push(officialBrandExclusion(input.marketplaceId, officialBrandFilter));
    }
    if (input.categoryIds.length) {
        conditions.push(inArray(products.rootCategoryId, input.categoryIds));
    }
    conditions.push(
        ...numericConditions(products.rootCategoryBsr, input.salesRank),
        ...numericConditions(products.keepaCurrentNewPrice, input.price),
        ...numericConditions(products.keepaMonthlySold, input.boughtInPastMonth),
        ...dateConditions(products.dateFirstAvailable, input.firstAvailableAt),
        ...dateConditions(products.createdAt, input.discoveredAt),
        ...dateConditions(productSearchUpdatedAt, input.updatedAt)
    );
    if (input.facets.length) {
        conditions.push(sql`exists (
        select 1 from product_facets pf join product_facet_values pfv on pfv.id = pf.facet_value_id
        where pf.product_id = ${products.id} and (${sql.join(
            input.facets.map(
                value => sql`(pfv.facet = ${value.facet} and pfv.name = ${value.name})`
            ),
            sql` or `
        )})
    )`);
    }
    const grid = productGridPredicates(
        input,
        {
            bsr: products.rootCategoryBsr,
            firstAvailableAt: products.dateFirstAvailable,
            hasNiche: products.hasNiche,
        },
        now
    );
    const base = and(...conditions) ?? sql`true`;
    return {
        base,
        grid,
        where: and(base, grid.tier, grid.published, grid.niche),
        relevance: text.relevance,
    };
};

const officialBrandExclusion = (marketplaceId: string, form: 'antiJoin' | 'array') => {
    if (form === 'array') {
        const brand = products.brand;
        const key = sql`case when ${brand} collate "C" !~ '[^ -~]|[ ]{2}'
            then lower(btrim(${brand})) else ${productBrandKey(brand)} end`;
        return sql`(${brand} is null or not (${key} = any (
        array(
            select ${officialBrands.normalizedBrand} from ${officialBrands}
            where ${officialBrands.marketplaceId} = ${marketplaceId}
        )
    )))`;
    }
    return sql`not exists (
        select 1 from ${officialBrands} where ${officialBrands.marketplaceId} = ${products.marketplaceId}
            and ${officialBrands.normalizedBrand} = ${productBrandKey(products.brand)}
    )`;
};

const numericConditions = (column: SQLWrapper, range: ProductSearchInput['salesRank']) => [
    range?.min === undefined ? undefined : gte(sql`${column}`, range.min),
    range?.max === undefined ? undefined : lte(sql`${column}`, range.max),
];

const dateConditions = (column: SQLWrapper, range: ProductSearchInput['updatedAt']) => [
    range?.after ? sql`${column} >= ${range.after}::timestamp` : undefined,
    range?.before ? sql`${column} <= ${range.before}::timestamp` : undefined,
];
