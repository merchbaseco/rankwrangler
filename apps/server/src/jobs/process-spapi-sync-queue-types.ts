export type ProcessSpApiSyncQueueResult = {
    didWork: boolean;
    marketplaceId: string | null;
    queueCount: number;
    upsertedCount: number;
    deletedCount: number;
    unrankedRechecks: number;
    newlyRanked: number;
    hasMore: boolean;
};
