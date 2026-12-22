export const KEEPA_STALE_REFRESH_MS = 48 * 60 * 60 * 1000;

export const isKeepaSyncStale = ({
    keepaLastSyncAt,
    nowMs = Date.now(),
}: {
    keepaLastSyncAt: string | null;
    nowMs?: number;
}) => {
    if (!keepaLastSyncAt) {
        return true;
    }
    const lastSync = Date.parse(keepaLastSyncAt);
    if (!Number.isFinite(lastSync)) {
        return true;
    }
    return nowMs - lastSync > KEEPA_STALE_REFRESH_MS;
};

export const shouldAutoSyncKeepa = ({
    hasChecked,
    isRankQueryError,
    isRankQueryLoading,
    isStale,
}: {
    hasChecked: boolean;
    isRankQueryError: boolean;
    isRankQueryLoading: boolean;
    isStale: boolean;
}) => !(hasChecked || isRankQueryLoading || isRankQueryError) && isStale;

type PollableOperation =
    | { id: string; status: 'pending'; retryAfterSeconds: number }
    | { id: string; status: 'completed'; resource: unknown; error: unknown };

export const operationPollingInterval = (operation: PollableOperation | undefined) =>
    operation?.status === 'pending' ? operation.retryAfterSeconds * 1000 : false;

interface HistoryRefreshIdentity {
    readonly operationId: string;
    readonly marketplaceId: string;
    readonly asin: string;
}

export const createHistoryRefreshHandlers = ({
    invalidateHistory,
    invalidateOperation,
    ...identity
}: HistoryRefreshIdentity & {
    invalidateHistory: () => Promise<unknown>;
    invalidateOperation: (operationId: string) => Promise<unknown>;
}) => {
    const invalidateActiveReads = async () => {
        await Promise.all([invalidateOperation(identity.operationId), invalidateHistory()]);
    };
    return {
        onCompleted: async (event: HistoryRefreshIdentity) => {
            if (
                event.operationId !== identity.operationId ||
                event.marketplaceId !== identity.marketplaceId ||
                event.asin !== identity.asin
            ) {
                return;
            }
            await invalidateActiveReads();
        },
        onReconnect: invalidateActiveReads,
    };
};
