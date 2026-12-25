import { TRPCError } from '@trpc/server';
import type { ProductSearchInput } from '@/api/product-search-input';
import { hasKeywordHeadRun } from '@/db/product-search-ranking';
import { CatalogSearchBillingError } from '@/services/catalog-search';
import { awaitCatalogSearchRetrieval } from '@/services/catalog-search-retrieval';
import { mapRetrievalError } from '@/services/retrieval-coordinator';
import { searchProducts } from './product-search';

export interface CollectingProductSearchDeps {
    searchProducts: (input: ProductSearchInput, owner: string) => ReturnType<typeof searchProducts>;
    hasKeywordHeadRun: typeof hasKeywordHeadRun;
    collectKeywordHead: typeof awaitCatalogSearchRetrieval;
}

const defaultDeps: CollectingProductSearchDeps = {
    searchProducts: (input, owner) =>
        searchProducts(input, { owner, recordInterest: 'background' }),
    hasKeywordHeadRun,
    collectKeywordHead: awaitCatalogSearchRetrieval,
};

export const searchProductsCollectingTerm = async (
    input: ProductSearchInput,
    caller: { serviceAccountId: string; ownerMerchbaseUserId: string; signal?: AbortSignal },
    deps: CollectingProductSearchDeps = defaultDeps
) => {
    const stored = await deps.searchProducts(input, caller.ownerMerchbaseUserId);
    if (
        !input.term ||
        input.cursor ||
        stored.items.length > 0 ||
        input.marketplaceId !== US_MARKETPLACE_ID ||
        (await deps.hasKeywordHeadRun(input.term))
    ) {
        return stored;
    }
    try {
        await deps.collectKeywordHead({ term: input.term, ...caller });
    } catch (error) {
        if (error instanceof CatalogSearchBillingError) {
            throw new TRPCError({
                code:
                    error.reason === 'usageLimitExceeded'
                        ? 'TOO_MANY_REQUESTS'
                        : 'SERVICE_UNAVAILABLE',
                message: error.message,
                cause: error,
            });
        }
        throw mapRetrievalError(error);
    }
    return await deps.searchProducts(input, caller.ownerMerchbaseUserId);
};

const US_MARKETPLACE_ID = 'ATVPDKIKX0DER';
