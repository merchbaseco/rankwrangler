import { and, type SQL, sql } from 'drizzle-orm';
import { readSalesCurve } from '@/services/sales-curve';
import { bsrTierMax } from '@/services/bsr-tiers';
import type { SalesCurveShape } from '@/services/sales-curve-fit';
import type { StoredProductSearchInput } from '@/api/product-search-input';
import { runSearchRead } from './product-search-read';
import { firstRankTerm, probedPageIds, rankPageIds, rankProbe } from './product-search-query';
import { hasTieredSearchTerm, searchTiers, topTitles } from './product-search-tiers';
import { getMarketplaceCurrencyCode } from './product/marketplace-currency';
import { products } from './product-schema';
import { productSearchFilters } from './product-search-filters';
import {
    InvalidProductSearchCursorError,
    productSearchSort,
    productSearchUpdatedAt,
} from './product-search-sort';
import {
    estimatedMonthlySalesColumn,
    keywordPositionColumn,
    monthlySalesSortColumn,
    relevanceColumn,
} from './product-search-ranking';
import { chooseTextForm, estimateTitleMatches } from './product-search-text-filter';

export type ProductExtraColumn<T> = (product: { id: SQL; marketplaceId: SQL; asin: SQL }) => SQL<T>;

export const MAX_SEARCH_OFFSET = 10_000;

export const searchStoredProducts = async <Extra = never>(
    input: StoredProductSearchInput,
    {
        now = new Date(),
        owner = 'system',
        extra,
        curve,
    }: {
        now?: Date;
        owner?: string;
        extra?: ProductExtraColumn<Extra>;
        curve?: SalesCurveShape | null;
    } = {}
) => {
    const size = input.pageSize ?? input.limit;
    const offset = input.page ? (input.page - 1) * size : 0;
    if (offset > MAX_SEARCH_OFFSET) {
        throw new InvalidProductSearchCursorError(
            `Pages reach ${MAX_SEARCH_OFFSET.toLocaleString('en-US')} rows deep; narrow the search or continue with the cursor.`
        );
    }
    const [textForm, fit] = await Promise.all([
        input.sort === 'relevance' ? chooseTextForm(input) : ('row' as const),
        curve === undefined ? readSalesCurve(input.marketplaceId).then(read => read.curve) : curve,
    ]);
    const rankPage = input.sort === 'salesRankAsc' && hasTieredSearchTerm(input.term);
    const filters = productSearchFilters(
        input,
        now,
        rankPage ? 'rankPage' : textForm,
        rankPage ? 'array' : 'antiJoin'
    );
    const position = keywordPositionColumn(input);
    const estimate = estimatedMonthlySalesColumn(fit);
    const sorted = textForm === 'row' && input.sort === 'relevance' ? 'salesRankAsc' : input.sort;
    const sort = productSearchSort(
        { ...input, sort: sorted, ...(input.page ? { cursor: null } : {}) },
        {
            relevance: relevanceColumn(position, filters.relevance),
            monthlySales: monthlySalesSortColumn(estimate),
        }
    );
    const firstTerm = rankPage && firstRankTerm(input, sort.cursor, offset);
    const rows = await runSearchRead(owner, async tx => {
        const where = and(filters.where, sort.after);
        const read = (condition: SQL | undefined, skip = offset) =>
            tx
                .select({
                    id: products.id,
                    sortValue: sort.value,
                    marketplaceId: products.marketplaceId,
                    asin: products.asin,
                    title: products.title,
                    brand: products.brand,
                    bullet1: products.bullet1,
                    bullet2: products.bullet2,
                    imageUrl: products.thumbnailUrl,
                    isMerchListing: products.isMerchListing,
                    amazonListingStatus: products.amazonListingStatus,
                    categoryId: products.rootCategoryId,
                    salesRank: products.rootCategoryBsr,
                    average30: products.keepaBsrAverage30,
                    average90: products.keepaBsrAverage90,
                    drops30: products.keepaSalesRankDrops30,
                    drops90: products.keepaSalesRankDrops90,
                    drops180: products.keepaSalesRankDrops180,
                    drops365: products.keepaSalesRankDrops365,
                    boughtInPastMonth: products.keepaMonthlySold,
                    estimatedMonthlySales: estimate,
                    keywordPosition: position,
                    priceMinor: products.keepaCurrentNewPrice,
                    firstAvailableAt: products.dateFirstAvailable,
                    discoveredAt: products.createdAt,
                    updatedAt: productSearchUpdatedAt,
                    // WARNING: Drizzle renders a bare "id" in a single-table select, which this subquery would bind to pfv.id
                    facets: sql<Array<{ facet: string; name: string }>>`coalesce((
            select jsonb_agg(jsonb_build_object('facet', pfv.facet, 'name', pfv.name) order by pfv.facet, pfv.name)
            from product_facets pf join product_facet_values pfv on pfv.id = pf.facet_value_id
            where pf.product_id = ${products}.${sql.identifier(products.id.name)}
        ), '[]'::jsonb)`,
                    extra: extra ? extra(qualifiedColumns) : sql<null>`null`,
                })
                .from(products)
                .where(condition)
                .orderBy(...sort.order)
                .limit(size + 1)
                .offset(skip);
        if (rankPage) {
            const tierMax = input.tiers?.length === 1 ? bsrTierMax[input.tiers[0]] : null;
            if ((input.salesRank?.max ?? Infinity) < 50_000 || (tierMax ?? Infinity) < 50_000)
                return await read(and(where, topTitles(products)));
            const sparse = !!firstTerm && (await estimateTitleMatches(tx, firstTerm)) <= 10_000;
            const probe = await rankProbe(input, sort.cursor, size + 1 + offset, term =>
                estimateTitleMatches(tx, term)
            );
            const page = probe
                ? probedPageIds(probe, where, size, offset)
                : rankPageIds(where, size, offset, sparse);
            return await read(sql`${products.id} = any(array(${page}))`, 0);
        }
        for (const tier of searchTiers(input, fit)) {
            const ranked = await read(and(where, tier.where(products)));
            if (ranked.length > size && tier.complete(ranked[size].sortValue)) return ranked;
        }
        return await read(where);
    }, firstTerm ? 'rankedTitle' : 'grid');
    const page = rows.slice(0, size);
    const last = page.at(-1);
    return {
        items: page.map(row => {
            const currencyCode = getMarketplaceCurrencyCode(row.marketplaceId);
            const item = {
                marketplaceId: row.marketplaceId,
                asin: row.asin,
                title: row.title,
                brand: row.brand,
                bullet1: row.bullet1,
                bullet2: row.bullet2,
                imageUrl: row.imageUrl,
                isMerchListing: row.isMerchListing,
                amazonListingStatus: row.amazonListingStatus,
                categoryId: row.categoryId,
                salesRank: row.salesRank,
                salesRankAverages: { last30Days: row.average30, last90Days: row.average90 },
                salesRankDrops: {
                    last30Days: row.drops30,
                    last90Days: row.drops90,
                    last180Days: row.drops180,
                    last365Days: row.drops365,
                },
                boughtInPastMonth: row.boughtInPastMonth,
                estimatedMonthlySales: row.estimatedMonthlySales,
                keywordPosition: row.keywordPosition,
                price:
                    row.priceMinor !== null && currencyCode
                        ? { amountMinor: row.priceMinor, currencyCode }
                        : null,
                firstAvailableAt: row.firstAvailableAt?.toISOString() ?? null,
                discoveredAt: row.discoveredAt.toISOString(),
                updatedAt: row.updatedAt.toISOString(),
                facets: row.facets,
            };
            return (extra ? { ...item, extra: row.extra } : item) as SearchItem<typeof item, Extra>;
        }),
        nextCursor: rows.length > size && last ? sort.encode(last) : null,
    };
};

type SearchItem<Item, Extra> = [Extra] extends [never] ? Item : Item & { extra: Extra };

const qualifiedColumns = {
    id: sql`${products}.${sql.identifier(products.id.name)}`,
    marketplaceId: sql`${products}.${sql.identifier(products.marketplaceId.name)}`,
    asin: sql`${products}.${sql.identifier(products.asin.name)}`,
};
