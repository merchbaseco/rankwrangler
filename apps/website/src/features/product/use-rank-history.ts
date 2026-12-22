import { useMemo } from 'react';
import type { RankPoint } from '@rankwrangler/history-chart/sparkline-geometry';
import { api } from '@/lib/trpc';
import { historyPoints } from './history-points';
import type { ProductIdentity } from './product-identity';
import { type HistoryRange, historyRangeDays } from '@rankwrangler/history-chart/rank-history-axis';

export const useRankHistory = (identity: ProductIdentity, range: HistoryRange) => {
    // WARNING: fix the window start per range so the query key stays stable
    const startAt = useMemo(() => {
        const days = historyRangeDays[range];
        return days === null ? undefined : new Date(Date.now() - days * 86_400_000).toISOString();
    }, [range]);
    const query = api.api.app.getProductHistory.useQuery(
        rankHistoryInput(identity, startAt),
        { placeholderData: previous => previous, refetchOnWindowFocus: false, staleTime: 30_000 }
    );

    const series = useMemo<RankPoint[]>(
        () =>
            historyPoints(query.data).flatMap(point =>
                point.value === null || point.isMissing || point.value <= 0
                    ? []
                    : [{ at: point.observedAt, salesRank: point.value }]
            ),
        [query.data]
    );

    const data = query.data && 'points' in query.data ? query.data : null;
    return {
        isError: query.isError,
        isFetching: query.isFetching,
        isLoading: query.isLoading,
        latestImportAt: data?.latestImportAt ?? null,
        operation: data?.operation ?? null,
        series,
    };
};

export const rankHistoryInput = ({ asin, marketplaceId }: ProductIdentity, startAt?: string) => ({
    asin,
    limit: 5000,
    marketplaceId,
    metric: 'bsrMain' as const,
    // WARNING: stored history only, so changing range never spends a Keepa request
    refresh: 'none' as const,
    startAt,
});
