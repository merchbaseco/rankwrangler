const DAY_IN_MS = 24 * 60 * 60 * 1000;
const MINUTE_IN_MS = 60 * 1000;

export const KEEPA_TWICE_DAILY_AUTO_BSR_THRESHOLD = 50000;
export const KEEPA_DAILY_AUTO_BSR_THRESHOLD = 300000;
export const KEEPA_WEEKLY_AUTO_BSR_THRESHOLD = 600000;
export const KEEPA_BIWEEKLY_AUTO_BSR_THRESHOLD = 1000000;
// Four-tier cadence (<50k daily, 50k–300k every 2 days, 300k–600k weekly, 600k–1M every 14 days)
// preserves weekly coverage for mid-tier sellers while keeping standing load well under refill.
export const KEEPA_TWICE_DAILY_ENQUEUE_MIN_REFRESH_INTERVAL_MS = DAY_IN_MS;
export const KEEPA_DAILY_ENQUEUE_MIN_REFRESH_INTERVAL_MS = 2 * DAY_IN_MS;
export const KEEPA_WEEKLY_ENQUEUE_MIN_REFRESH_INTERVAL_MS = 7 * DAY_IN_MS;
export const KEEPA_BIWEEKLY_ENQUEUE_MIN_REFRESH_INTERVAL_MS = 14 * DAY_IN_MS;
export const KEEPA_ON_DEMAND_REFRESH_INTERVAL_MS = 14 * DAY_IN_MS;
export const KEEPA_FETCH_SUCCESS_GUARD_INTERVAL_MS = DAY_IN_MS / 2;
export const KEEPA_RESOURCE_NOT_FOUND_COOLDOWN_MS = DAY_IN_MS;
export const KEEPA_FAILURE_RETRY_BASE_MS = 5 * MINUTE_IN_MS;
export const KEEPA_FAILURE_RETRY_MAX_MS = DAY_IN_MS;
// The scheduled top-up keeps about this much refill queued: enough that the bucket drains between
// scans when a backlog of due work exists, short enough to stay a cheap read.
export const KEEPA_REFRESH_QUEUE_TARGET_MINUTES = 30;
export const KEEPA_REFRESH_QUEUE_FALLBACK_TARGET = 600;

type KeepaRefreshPolicyBucket = {
    key: string;
    label: string;
    refreshEveryLabel: string;
    hint: string | null;
    isAutoRefresh: boolean;
};

export const KEEPA_REFRESH_POLICY_BUCKETS = [
    {
        key: 'daily',
        label: '< 300k',
        refreshEveryLabel: '1–2 days',
        hint: 'Daily under 50k BSR, every 2 days otherwise.',
        isAutoRefresh: true,
    },
    {
        key: 'weekly',
        label: '300k – 600k',
        refreshEveryLabel: 'Weekly',
        hint: null,
        isAutoRefresh: true,
    },
    {
        key: 'biweekly',
        label: '600k – 1M',
        refreshEveryLabel: '14 days',
        hint: null,
        isAutoRefresh: true,
    },
    {
        key: 'onDemand',
        label: '≥ 1M',
        refreshEveryLabel: 'On demand',
        hint: 'Synced only when someone opens the Product.',
        isAutoRefresh: false,
    },
    {
        key: 'merchMissingBsr',
        label: 'No BSR',
        refreshEveryLabel: 'Never',
        hint: 'Merch listings Amazon reports without a BSR.',
        isAutoRefresh: false,
    },
    {
        key: 'nonMerch',
        label: 'Non-Merch',
        refreshEveryLabel: 'Never',
        hint: null,
        isAutoRefresh: false,
    },
] as const satisfies readonly KeepaRefreshPolicyBucket[];

export type KeepaRefreshPolicyBucketKey = (typeof KEEPA_REFRESH_POLICY_BUCKETS)[number]['key'];

export const getKeepaRefreshPolicyBucketKey = (
    isMerchListing: boolean,
    rootCategoryBsr: number | null
) => {
    if (!isMerchListing) {
        return 'nonMerch' as const;
    }

    if (typeof rootCategoryBsr !== 'number' || !Number.isFinite(rootCategoryBsr)) {
        return 'merchMissingBsr' as const;
    }

    if (rootCategoryBsr < KEEPA_DAILY_AUTO_BSR_THRESHOLD) {
        return 'daily' as const;
    }

    if (rootCategoryBsr < KEEPA_WEEKLY_AUTO_BSR_THRESHOLD) {
        return 'weekly' as const;
    }

    if (rootCategoryBsr < KEEPA_BIWEEKLY_AUTO_BSR_THRESHOLD) {
        return 'biweekly' as const;
    }

    return 'onDemand' as const;
};

export const isEligibleForKeepaHistoryRefresh = (
    isMerchListing: boolean,
    rootCategoryBsr: number | null
) => {
    const policyBucket = getKeepaRefreshPolicyBucketKey(isMerchListing, rootCategoryBsr);
    return policyBucket === 'daily' || policyBucket === 'weekly' || policyBucket === 'biweekly';
};

export const getKeepaEnqueueMinRefreshIntervalMs = (
    isMerchListing: boolean,
    rootCategoryBsr: number | null
) => {
    const policyBucket = getKeepaRefreshPolicyBucketKey(isMerchListing, rootCategoryBsr);
    switch (policyBucket) {
        case 'daily':
            return (rootCategoryBsr ?? Number.POSITIVE_INFINITY) < KEEPA_TWICE_DAILY_AUTO_BSR_THRESHOLD
                ? KEEPA_TWICE_DAILY_ENQUEUE_MIN_REFRESH_INTERVAL_MS
                : KEEPA_DAILY_ENQUEUE_MIN_REFRESH_INTERVAL_MS;
        case 'weekly':
            return KEEPA_WEEKLY_ENQUEUE_MIN_REFRESH_INTERVAL_MS;
        case 'biweekly':
            return KEEPA_BIWEEKLY_ENQUEUE_MIN_REFRESH_INTERVAL_MS;
        case 'onDemand':
        case 'merchMissingBsr':
        case 'nonMerch':
            return null;
    }
};

export const getKeepaRefreshDecision = ({
    isMerchListing,
    rootCategoryBsr,
    keepaFetchedAt,
    now = new Date(),
}: {
    isMerchListing: boolean;
    rootCategoryBsr: number | null;
    keepaFetchedAt: Date | null;
    now?: Date;
}) => {
    const refreshIntervalMs = getKeepaEnqueueMinRefreshIntervalMs(
        isMerchListing,
        rootCategoryBsr
    );
    if (refreshIntervalMs === null) {
        return { shouldRefresh: false, reason: 'not_eligible' } as const;
    }

    if (!keepaFetchedAt) {
        return { shouldRefresh: true, reason: 'never_fetched' } as const;
    }

    const staleBefore = now.getTime() - refreshIntervalMs;
    if (keepaFetchedAt.getTime() <= staleBefore) {
        return { shouldRefresh: true, reason: 'stale_product' } as const;
    }

    return { shouldRefresh: false, reason: 'fresh_product' } as const;
};

export type ReadTriggeredKeepaRefreshTier = 'auto' | 'on_demand';

export type ReadTriggeredKeepaRefreshDecision =
    | {
          readonly shouldRefresh: false;
          readonly reason: 'inactive' | 'not_eligible' | 'fresh_product';
      }
    | {
          readonly shouldRefresh: true;
          readonly reason: 'never_fetched' | 'stale_product';
          readonly tier: ReadTriggeredKeepaRefreshTier;
      };

export const getReadTriggeredKeepaRefreshDecision = ({
    amazonListingStatus,
    isMerchListing,
    rootCategoryBsr,
    keepaFetchedAt,
    now = new Date(),
}: {
    amazonListingStatus: 'active' | 'deleted';
    isMerchListing: boolean;
    rootCategoryBsr: number | null;
    keepaFetchedAt: Date | null;
    now?: Date;
}): ReadTriggeredKeepaRefreshDecision => {
    if (amazonListingStatus !== 'active') {
        return { shouldRefresh: false, reason: 'inactive' };
    }

    const policyBucket = getKeepaRefreshPolicyBucketKey(isMerchListing, rootCategoryBsr);
    switch (policyBucket) {
        case 'daily':
        case 'weekly':
        case 'biweekly': {
            const refreshIntervalMs = getKeepaEnqueueMinRefreshIntervalMs(
                isMerchListing,
                rootCategoryBsr
            ) as number;
            if (!keepaFetchedAt) {
                return { shouldRefresh: true, reason: 'never_fetched', tier: 'auto' };
            }
            if (keepaFetchedAt.getTime() <= now.getTime() - refreshIntervalMs) {
                return { shouldRefresh: true, reason: 'stale_product', tier: 'auto' };
            }
            return { shouldRefresh: false, reason: 'fresh_product' };
        }
        case 'onDemand': {
            if (!keepaFetchedAt) {
                return { shouldRefresh: true, reason: 'never_fetched', tier: 'on_demand' };
            }
            if (keepaFetchedAt.getTime() <= now.getTime() - KEEPA_ON_DEMAND_REFRESH_INTERVAL_MS) {
                return { shouldRefresh: true, reason: 'stale_product', tier: 'on_demand' };
            }
            return { shouldRefresh: false, reason: 'fresh_product' };
        }
        case 'merchMissingBsr':
        case 'nonMerch':
            return { shouldRefresh: false, reason: 'not_eligible' };
    }
};

export const getKeepaFailureRetryDelayMs = (failureCount: number) => {
    const normalizedFailureCount = Math.max(1, Math.trunc(failureCount));
    return Math.min(
        KEEPA_FAILURE_RETRY_MAX_MS,
        KEEPA_FAILURE_RETRY_BASE_MS * 2 ** (normalizedFailureCount - 1)
    );
};
