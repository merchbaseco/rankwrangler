import { api } from '@/lib/trpc';
import type { ProductIdentity } from './product-identity';

export const useProductFacets = (identity: ProductIdentity) => {
    const query = api.api.app.getProductFacets.useQuery(identity, {
        refetchOnWindowFocus: false,
        staleTime: 60_000,
    });
    return { facets: query.data ?? [], isLoading: query.isLoading };
};
