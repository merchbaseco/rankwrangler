import { parseNicheFacetKey } from '@/features/niche/niche-facet';
import type { RouterInputs } from '@/lib/trpc';
import {
    type ExploreFilters,
    exploreSortInputs,
    listingTypeInputs,
    priceBandRanges,
} from './explore-filters';

type SearchInput = RouterInputs['api']['app']['product']['search'];
export type FacetsInput = RouterInputs['api']['app']['product']['searchFacets'];

export type ExploreNarrowing = Pick<
    ExploreFilters,
    'brand' | 'listing' | 'niche' | 'nicheState' | 'price' | 'published' | 'q' | 'tiers'
>;

export const exploreFacetsInput = (filters: ExploreNarrowing): FacetsInput => {
    const niche = filters.niche ? parseNicheFacetKey(filters.niche) : null;
    return {
        brands: filters.brand ? [filters.brand] : [],
        facets: niche ? [niche] : [],
        isMerchListing: listingTypeInputs[filters.listing],
        niche: filters.nicheState,
        price: filters.price === 'any' ? undefined : priceBandRanges[filters.price],
        published: filters.published,
        term: filters.q.trim() || undefined,
        tiers: [...filters.tiers],
    };
};

export const exploreSearchInput = (filters: ExploreFilters): SearchInput => ({
    ...exploreFacetsInput(filters),
    page: filters.page,
    pageSize: filters.pageSize,
    // WARNING: keep false so typing only reads; true would record search phrases as the user types.
    recordInterest: false,
    sort: exploreSortInputs[filters.sort],
});
