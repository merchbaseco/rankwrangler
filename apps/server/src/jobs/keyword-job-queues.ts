export const keywordQueues = {
    scan: 'scan-keyword',
    autocomplete: 'autocomplete-keyword',
    brandAnalytics: 'import-brand-analytics',
    brandAnalyticsKeywords: 'register-brand-analytics-keywords',
} as const;
export const keywordQueueOptions = {
    policy: 'exclusive',
    retryLimit: 0,
    expireInSeconds: 600,
} as const;

// WARNING: Re-checks must outrank trials; unsplit, ~200k queued trial checks delayed re-checks by hours.
export const scanPriority = { recheck: 2, head: 1, depth: 0 } as const;
