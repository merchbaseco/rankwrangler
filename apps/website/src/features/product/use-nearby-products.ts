import { useMemo } from 'react';
import type { NicheFacet } from '@/features/niche/niche-facet';
import { api } from '@/lib/trpc';
import type { ProductIdentity } from './product-identity';

const NEARBY_LIMIT = 6;

export const useNearbyProducts = (
    identity: ProductIdentity,
    niche: NicheFacet | null,
    isWanted: boolean
) => {
    const input = useMemo(
        () => ({
            facets: niche ? [{ facet: niche.facet, name: niche.name }] : [],
            limit: NEARBY_LIMIT + 1,
            marketplaceId: identity.marketplaceId,
            sort: 'salesRankAsc' as const,
        }),
        [identity.marketplaceId, niche]
    );
    const query = api.api.app.product.search.useQuery(input, {
        enabled: niche !== null && isWanted,
        refetchOnWindowFocus: false,
        staleTime: 60_000,
    });
    const products = useMemo(
        () =>
            (query.data?.items ?? [])
                .filter(item => item.asin !== identity.asin)
                .slice(0, NEARBY_LIMIT),
        [identity.asin, query.data]
    );
    return { isLoading: niche !== null && (!isWanted || query.isLoading), products };
};
