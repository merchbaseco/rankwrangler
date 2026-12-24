import type { PublicRouterInputs, PublicRouterOutputs, RankWranglerClient } from '../src/index';

type Equal<Left, Right> =
    (<Value>() => Value extends Left ? 1 : 2) extends <Value>() => Value extends Right ? 1 : 2
        ? true
        : false;
type Assert<Condition extends true> = Condition;
type ProductSearchInput = PublicRouterInputs['product']['search'];
type ProductGetInput = PublicRouterInputs['product']['get'];
type ProductGetManyInput = PublicRouterInputs['product']['getMany'];
type ProductHistoryInput = PublicRouterInputs['product']['history'];
type ProductOutput = PublicRouterOutputs['product']['get'];
type ProductGetManyOutput = PublicRouterOutputs['product']['getMany'];
type ProductHistoryOutput = PublicRouterOutputs['product']['history'];
type KeywordGetInput = PublicRouterInputs['keyword']['get'];
type ProductSearchOutput = PublicRouterOutputs['product']['search'];
type ProductSearchMutation = RankWranglerClient['product']['search'];
type ProductGetManyMutation = RankWranglerClient['product']['getMany'];

export type PublicNamespaceContract = Assert<
    Equal<keyof PublicRouterInputs, 'product' | 'keyword'>
>;
export type ProductProcedureContract = Assert<
    Equal<keyof PublicRouterInputs['product'], 'get' | 'getMany' | 'search' | 'history'>
>;
export type KeywordProcedureContract = Assert<
    Equal<keyof PublicRouterInputs['keyword'], 'get' | 'list'>
>;
export type ProductSearchOutputContract = Assert<
    Equal<Awaited<ReturnType<ProductSearchMutation['query']>>, ProductSearchOutput>
>;
export type ProductSearchOutputKeysContract = Assert<
    Equal<keyof ProductSearchOutput, 'items' | 'nextCursor' | 'coverage'>
>;
export type ProductSearchItemKeysContract = Assert<
    Equal<
        keyof ProductSearchOutput['items'][number],
        | 'marketplaceId'
        | 'asin'
        | 'title'
        | 'brand'
        | 'bullet1'
        | 'bullet2'
        | 'imageUrl'
        | 'isMerchListing'
        | 'amazonListingStatus'
        | 'categoryId'
        | 'salesRank'
        | 'salesRankAverages'
        | 'salesRankDrops'
        | 'boughtInPastMonth'
        | 'estimatedMonthlySales'
        | 'keywordPosition'
        | 'price'
        | 'firstAvailableAt'
        | 'discoveredAt'
        | 'updatedAt'
        | 'facets'
    >
>;
export type KeywordListInputContract = Assert<
    Equal<
        keyof PublicRouterInputs['keyword']['list'],
        'term' | 'stage' | 'freshness' | 'heat' | 'sort' | 'limit' | 'cursor'
    >
>;
export type ProductGetInputContract = Assert<
    Equal<keyof ProductGetInput, 'marketplaceId' | 'asin' | 'include'>
>;
export type ProductGetManyInputContract = Assert<Equal<keyof ProductGetManyInput, 'products'>>;
export type ProductGetManyOutputContract = Assert<
    Equal<Awaited<ReturnType<ProductGetManyMutation['mutate']>>, ProductGetManyOutput>
>;
export type ProductGetManyOutputKeysContract = Assert<
    Equal<
        keyof ProductGetManyOutput[number],
        | 'marketplaceId'
        | 'asin'
        | 'title'
        | 'imageUrl'
        | 'amazonListingStatus'
        | 'firstAvailableAt'
        | 'category'
        | 'salesRank'
    >
>;
export type ProductOutputContract = Assert<
    Equal<
        keyof ProductOutput,
        | 'marketplaceId'
        | 'asin'
        | 'listing'
        | 'category'
        | 'salesRank'
        | 'salesRankAverages'
        | 'salesRankDrops'
        | 'price'
        | 'boughtInPastMonth'
        | 'estimatedMonthlySales'
    >
>;
export type ProductHistoryInputContract = Assert<
    Equal<
        keyof ProductHistoryInput,
        'marketplaceId' | 'asin' | 'bucket' | 'days' | 'endAt' | 'limit' | 'metrics' | 'startAt'
    >
>;
export type ProductHistoryOutputContract = Assert<
    Equal<keyof ProductHistoryOutput, 'marketplaceId' | 'asin' | 'range' | 'series'>
>;
export type KeywordGetInputContract = Assert<Equal<keyof KeywordGetInput, 'keyword'>>;

export const productSearchInput: ProductSearchInput = {
    term: 'retro gardening shirt',
};
