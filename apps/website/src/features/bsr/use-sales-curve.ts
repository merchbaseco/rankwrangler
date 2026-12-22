import { api } from '@/lib/trpc';
import type { SalesCurve } from './sales-estimate';

export const useSalesCurve = (): SalesCurve | null => {
    const query = api.api.app.product.salesCurve.useQuery(undefined, {
        refetchOnWindowFocus: false,
        staleTime: 3_600_000,
    });
    return query.data?.curve ?? null;
};
