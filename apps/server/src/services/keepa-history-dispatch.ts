// WARNING: A history fetch measures one Keepa token; each dispatch run is sized on that cost.
const KEEPA_TOKENS_PER_HISTORY_FETCH = 1;
// WARNING: Keepa would take a whole bucket at once; a bigger run may not finish inside the dispatch hold.
const KEEPA_MAX_HISTORY_DISPATCH_PER_RUN = 300;
export const KEEPA_HISTORY_REQUEST_BATCH_SIZE = 100;

export const getKeepaHistoryDispatchBatchSize = ({
    tokensLeft,
    reserveTokens,
}: {
    tokensLeft: number;
    reserveTokens: number;
}) => {
    const spendable = Math.max(0, tokensLeft - reserveTokens);
    return Math.min(
        Math.trunc(spendable / KEEPA_TOKENS_PER_HISTORY_FETCH),
        KEEPA_MAX_HISTORY_DISPATCH_PER_RUN
    );
};
