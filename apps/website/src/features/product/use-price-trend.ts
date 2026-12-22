import { useMemo } from 'react';
import { api } from '@/lib/trpc';
import { historyPoints } from './history-points';
import { priceTrendLabel } from './product-format';
import type { ProductIdentity } from './product-identity';

const WINDOW_DAYS = 90;
const DAY_MS = 86_400_000;

export const usePriceTrend = (identity: ProductIdentity, currencyCode: string | null) => {
    const query = api.api.app.getProductHistory.useQuery(priceTrendInput(identity), {
        refetchOnWindowFocus: false,
        staleTime: 60_000,
    });
    const label = useMemo(() => {
        const samples = historyPoints(query.data).flatMap(point =>
            point.value === null || point.isMissing || point.value <= 0 ? [] : [point.value]
        );
        return priceTrendLabel(samples, currencyCode, `${WINDOW_DAYS}d`);
    }, [currencyCode, query.data]);
    return { isLoading: query.isLoading, label };
};

export const priceTrendInput = ({ asin, marketplaceId }: ProductIdentity) => ({
    asin,
    limit: 5000,
    marketplaceId,
    metric: 'priceNew' as const,
    refresh: 'none' as const,
    // WARNING: open on a UTC day boundary so the key holds all day and prefetch builds the same one
    startAt: new Date((Math.floor(Date.now() / DAY_MS) - WINDOW_DAYS) * DAY_MS).toISOString(),
});
