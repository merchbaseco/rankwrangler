import type { KeywordDirectoryFacetsInput } from '@/api/keyword-directory-input';
import type { ProductSearchFacetsInput } from '@/api/product-search-input';
import { runBackground } from '@/db/index';
import { readKeywordDirectoryFacets } from '@/db/keyword-directory-facets';
import { readProductSearchFacets } from '@/db/product-search-facets';
import {
    isDefaultFacetsInput,
    readProductSearchFacetSnapshot,
} from '@/db/product-search-facet-snapshot';
import { readProductSearchSeasonality } from '@/db/product-search-seasonality';
import { createSwrCache } from '@/utils/swr-cache';

const productFacets = createSwrCache<Awaited<ReturnType<typeof readProductSearchFacets>>>({
    freshMs: 60_000,
    staleMs: 30 * 60_000,
    maxEntries: 200,
    runRefresh: runBackground,
});

const productSeasonality = createSwrCache<Awaited<ReturnType<typeof readProductSearchSeasonality>>>(
    {
        freshMs: 3_600_000,
        staleMs: 6 * 3_600_000,
        maxEntries: 200,
        runRefresh: runBackground,
    }
);

const keywordFacets = createSwrCache<Awaited<ReturnType<typeof readKeywordDirectoryFacets>>>({
    freshMs: 15_000,
    staleMs: 10 * 60_000,
    maxEntries: 100,
    runRefresh: runBackground,
});

export const readCachedProductSearchFacets = async (input: ProductSearchFacetsInput) => {
    if (isDefaultFacetsInput(input)) {
        const snapshot = await readProductSearchFacetSnapshot();
        if (snapshot) return snapshot.facets;
    }
    return productFacets(JSON.stringify(input), () => readProductSearchFacets(input));
};

export const readCachedProductSearchSeasonality = (input: ProductSearchFacetsInput) =>
    productSeasonality(JSON.stringify(input), () => readProductSearchSeasonality(input));

export const readCachedKeywordDirectoryFacets = (input: KeywordDirectoryFacetsInput) =>
    keywordFacets(JSON.stringify(input), () => readKeywordDirectoryFacets(input));
