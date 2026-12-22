import { keepPreviousData } from '@tanstack/react-query';
import { useMemo } from 'react';
import { api, type RouterOutputs } from '@/lib/trpc';
import type { ExploreFilters } from './explore-filters';
import { exploreFacetsInput } from './explore-search-input';

export type ExploreFacets = RouterOutputs['api']['app']['product']['searchFacets'];

export const useExploreFacets = (filters: ExploreFilters) => {
    const { brand, listing, niche, nicheState, price, published, q, tiers } = filters;
    const input = useMemo(
        () => exploreFacetsInput({ brand, listing, niche, nicheState, price, published, q, tiers }),
        [brand, listing, niche, nicheState, price, published, q, tiers]
    );
    const query = api.api.app.product.searchFacets.useQuery(input, {
        placeholderData: keepPreviousData,
        refetchOnWindowFocus: false,
        staleTime: 60_000,
    });
    return {
        facets: query.data ?? null,
        isLoading: query.isLoading,
        isStale: query.isPlaceholderData,
    };
};
