import { useMemo } from 'react';
import { api } from '@/lib/trpc';
import { historyPoints } from './history-points';
import type { ProductIdentity } from './product-identity';
import { type PriceSample, priceSteps } from '@rankwrangler/history-chart/price-steps';

/**
 * The listing's whole stored price history as steps: the new price a buyer
 * pays and the list price it is set at. Read whole, not per chart range, so a
 * window opens on the price already in force; Keepa price series are a handful
 * of changes, so this stays small. Stored history only (`refresh: 'none'`).
 */
export const usePriceHistory = ({ asin, marketplaceId }: ProductIdentity) => {
    const effective = api.api.app.getProductHistory.useQuery(
        { asin, limit: 5000, marketplaceId, metric: 'priceNew', refresh: 'none' },
        queryOptions
    );
    const list = api.api.app.getProductHistory.useQuery(
        { asin, limit: 5000, marketplaceId, metric: 'priceList', refresh: 'none' },
        queryOptions
    );
    const steps = useMemo(
        () => priceSteps(samples(effective.data), samples(list.data)),
        [effective.data, list.data]
    );
    return { isLoading: effective.isLoading || list.isLoading, steps };
};

const queryOptions = { refetchOnWindowFocus: false, staleTime: 60_000 } as const;

const samples = (read: Parameters<typeof historyPoints>[0]): PriceSample[] =>
    historyPoints(read).map(point => ({
        at: Date.parse(point.observedAt),
        cents: point.value === null || point.isMissing || point.value <= 0 ? null : point.value,
    }));
