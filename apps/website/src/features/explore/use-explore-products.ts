import { keepPreviousData } from '@tanstack/react-query';
import { useMemo } from 'react';
import { api, type RouterOutputs } from '@/lib/trpc';
import type { ExploreFilters } from './explore-filters';
import { exploreSearchInput } from './explore-search-input';

export type ExploreProduct = RouterOutputs['api']['app']['product']['search']['items'][number];

export const useExploreProducts = (filters: ExploreFilters) => {
    const input = useMemo(() => exploreSearchInput(filters), [filters]);
    const query = api.api.app.product.search.useQuery(input, {
        placeholderData: keepPreviousData,
        refetchOnWindowFocus: false,
        staleTime: 60_000,
    });
    return {
        error: query.error,
        isFetching: query.isFetching,
        isLoading: query.isLoading,
        products: query.data?.items ?? emptyProducts,
        hasNextPage:
            query.isPlaceholderData || !query.data ? undefined : Boolean(query.data.nextCursor),
    };
};

const emptyProducts: readonly ExploreProduct[] = [];
