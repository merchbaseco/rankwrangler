import type { readKeepaCapacitySnapshot } from '@/db/keepa-capacity-snapshot';

// WARNING: Keepa would take a whole bucket at once; a bigger run may not finish inside the dispatch hold.
const KEEPA_MAX_HISTORY_DISPATCH_PER_RUN = 300;
export const KEEPA_HISTORY_REQUEST_BATCH_SIZE = 100;

type Capacity = Pick<
    Awaited<ReturnType<typeof readKeepaCapacitySnapshot>>,
    | 'fresh'
    | 'estimatedTokensLeft'
    | 'productCost'
    | 'liveReserveTokens'
    | 'interactiveWaiting'
    | 'rollingHour'
>;

export const getKeepaHistoryDispatchBatchSize = (capacity: Capacity) => {
    const { estimatedTokensLeft, productCost, liveReserveTokens, rollingHour } = capacity;
    if (
        !capacity.fresh ||
        capacity.interactiveWaiting > 0 ||
        estimatedTokensLeft === null ||
        liveReserveTokens === null ||
        productCost === null ||
        productCost <= 0
    )
        return 0;

    const outstanding = rollingHour.reduce((sum, row) => sum + row.reservedUnknownTokens, 0);
    const spendable = Math.max(0, estimatedTokensLeft - liveReserveTokens - outstanding);
    return Math.min(Math.floor(spendable / productCost), KEEPA_MAX_HISTORY_DISPATCH_PER_RUN);
};
