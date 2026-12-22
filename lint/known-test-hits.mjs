const allow = {
    'landmines/no-cold-import-in-test': {
        'apps/server/src/jobs/catalog-search-completion.test.ts': 1,
        'apps/server/src/jobs/catalog-search.test.ts': 1,
        'apps/server/src/jobs/collect-due-catalog-queries.test.ts': 1,
        'apps/server/src/jobs/enqueue-scheduled-keepa-history-refresh.test.ts': 1,
        'apps/server/src/jobs/fetch-keepa-history-batch.test.ts': 1,
        'apps/server/src/jobs/job-router.test.ts': 1,
        'apps/server/src/jobs/process-keepa-history-refresh-queue.test.ts': 1,
        'apps/server/src/jobs/process-spapi-sync-queue-deadline.test.ts': 1,
        'apps/server/src/jobs/process-spapi-sync-queue.test.ts': 2,
        'apps/server/test/central-auth.db.test.ts': 1,
        'apps/server/test/internal-access.db.test.ts': 1,
        'apps/server/test/ssr-startup-build.test.ts': 3,
    },
    'landmines/no-cold-start-in-test': {
        'apps/server/test/ssr-startup-build.test.ts': 1,
    },
    'landmines/no-conditional-expect': {
        'apps/server/src/dev-seed/plan.test.ts': 5,
        'apps/server/test/discovery-agent-research.db.test.ts': 1,
    },
    'landmines/no-fixed-sleep': {
        'apps/server/src/jobs/gated-worker.test.ts': 2,
        'apps/server/src/services/product-retrieval-details.test.ts': 2,
        'apps/server/test/catalog-search-concurrency.db.test.ts': 2,
        'apps/server/test/keyword-standing.db.test.ts': 1,
        'apps/server/test/ssr-startup-build.test.ts': 1,
        'apps/website/src/features/keywords/keyword-directory-cache.test.ts': 1,
    },
    'landmines/no-flake-masking': {
        'apps/server/test/ssr-startup-build.test.ts': 1,
    },
    'landmines/no-unsignaled-poll': {
        'apps/server/test/ssr-startup-build.test.ts': 1,
    },
};

export const knownTestHits = Object.fromEntries(
    Object.entries(allow).map(([rule, files]) => [rule, ['error', { allow: files }]])
);
