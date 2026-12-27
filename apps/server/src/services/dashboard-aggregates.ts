import type { KeywordDirectoryFacetsInput } from '@/api/keyword-directory-input';
import type { ProductSearchFacetsInput } from '@/api/product-search-input';
import { runBackground } from '@/db/index';
import { readKeywordDirectoryFacets } from '@/db/keyword-directory-facets';
import {
    readProductSearchFacets,
    readProductSearchFacetsWithSeasonality,
} from '@/db/product-search-facets';
import {
    isDefaultFacetsInput,
    readProductSearchFacetSnapshot,
} from '@/db/product-search-facet-snapshot';
import { chooseProductScope, warmProductSamplePages } from '@/db/product-search-scope';
import {
    readProductSearchSeasonality,
    readSampledBsrSeries,
} from '@/db/product-search-seasonality';
import { createSwrCache } from '@/utils/swr-cache';
import { createAggregatePair, createSampleWarmup } from './dashboard-aggregate-cache';

const pair = createAggregatePair(chooseProductScope, readProductSearchFacetsWithSeasonality);
export const warmSampleAfterIdle = createSampleWarmup(() => runBackground(warmProductSamplePages));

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

export const readCachedProductSearchFacets = async (
    input: ProductSearchFacetsInput,
    owner?: string
) => {
    const defaultView = isDefaultFacetsInput(input);
    if (owner) warmSampleAfterIdle(defaultView);
    if (defaultView) {
        const snapshot = await readProductSearchFacetSnapshot();
        if (snapshot) return snapshot.facets;
    }
    return productFacets(JSON.stringify(input), async () => {
        const at = new Date();
        const combined = await pair('facets', input, at, owner ?? 'system');
        return combined?.facets ?? readProductSearchFacets(input, at, { owner });
    });
};

export const readCachedProductSearchSeasonality = (
    input: ProductSearchFacetsInput,
    owner?: string
) =>
    productSeasonality(JSON.stringify(input), () =>
        readProductSearchSeasonality(input, new Date(), owner, async (filters, at, user) => {
            const combined = await pair('seasonality', filters, at, user);
            return combined?.seasonalitySeries ?? readSampledBsrSeries(filters, at, user);
        })
    );

export const readCachedKeywordDirectoryFacets = (input: KeywordDirectoryFacetsInput) =>
    keywordFacets(JSON.stringify(input), () => readKeywordDirectoryFacets(input));
