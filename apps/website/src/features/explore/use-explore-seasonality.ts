import { useMemo } from 'react';
import { api } from '@/lib/trpc';
import type { ExploreFilters } from './explore-filters';
import { exploreFacetsInput } from './explore-search-input';

export const useExploreSeasonality = (filters: ExploreFilters) => {
    const { brand, listing, niche, nicheState, price, published, q, tiers } = filters;
    const input = useMemo(
        () => exploreFacetsInput({ brand, listing, niche, nicheState, price, published, q, tiers }),
        [brand, listing, niche, nicheState, price, published, q, tiers]
    );
    const query = api.api.app.product.searchSeasonality.useQuery(input, {
        enabled: q.trim() !== '',
        refetchOnWindowFocus: false,
        staleTime: 3_600_000,
    });
    return { isLoading: query.isLoading, season: query.data ?? null };
};
