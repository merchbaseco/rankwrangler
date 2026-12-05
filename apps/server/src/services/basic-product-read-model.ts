import type { ProductIdentity } from '@/db/product/get-products';
import type { AmazonListingStatus } from '@/types';
import { getProducts, type ProductRetrieval } from './product-retrieval';

/** How long one read waits on Products RankWrangler has never resolved before answering pending. */
const UNKNOWN_PRODUCT_WAIT_MS = 5000;

export interface BasicProduct {
    marketplaceId: string;
    asin: string;
    title: string | null;
    /** Amazon's main product image; null when none is known. */
    imageUrl: string | null;
    /**
     * `pending`: RankWrangler had never resolved this Product and is resolving it now; every
     * other field is null until a later read.
     */
    amazonListingStatus: AmazonListingStatus | 'pending';
    firstAvailableAt: string | null;
    category: { id: number; name: string | null } | null;
    /** Last-known root-category sales rank; reading it never waits on a history refresh. */
    salesRank: number | null;
}

interface BasicProductReadInput {
    products: ProductIdentity[];
    signal?: AbortSignal;
}

export interface BasicProductReadModelDeps {
    getProducts: typeof getProducts;
}

const defaultDeps: BasicProductReadModelDeps = {
    getProducts,
};

export const getBasicProductReadModels = async (
    input: BasicProductReadInput,
    deps: BasicProductReadModelDeps = defaultDeps
): Promise<BasicProduct[]> => {
    const products = await deps.getProducts({
        products: input.products,
        fetchPolicy: 'last-known',
        pendingAfterMs: UNKNOWN_PRODUCT_WAIT_MS,
        signal: input.signal,
    });

    return products.map(mapBasicProduct);
};

const mapBasicProduct = (retrieval: ProductRetrieval): BasicProduct => {
    if (retrieval.amazonListingStatus === 'pending') {
        return {
            ...retrieval.identity,
            title: null,
            imageUrl: null,
            amazonListingStatus: 'pending',
            firstAvailableAt: null,
            category: null,
            salesRank: null,
        };
    }

    return {
        ...retrieval.identity,
        title: retrieval.product?.title ?? null,
        imageUrl:
            retrieval.product?.thumbnail.status === 'available'
                ? retrieval.product.thumbnail.url
                : null,
        amazonListingStatus:
            retrieval.amazonListingStatus === 'deleted' ||
            retrieval.product?.amazonListingStatus === 'deleted'
                ? 'deleted'
                : 'active',
        firstAvailableAt: retrieval.product?.dateFirstAvailable ?? null,
        category: toCategory(retrieval.product),
        salesRank:
            retrieval.product?.keepa?.currentRootCategoryBsr ??
            retrieval.product?.rootCategoryBsr ??
            null,
    };
};

const toCategory = (product: ProductRetrieval['product']): BasicProduct['category'] => {
    const id = product?.rootCategoryId ?? null;
    return id === null ? null : { id, name: product?.rootCategoryDisplayName ?? null };
};
