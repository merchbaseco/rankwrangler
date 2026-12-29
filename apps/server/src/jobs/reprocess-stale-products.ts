import { z } from 'zod';
import { defineJob } from '@/jobs/job-router';
import { createEventLogSafe } from '@/services/event-logs';
import { getErrorMessage } from '@/services/job-executions-utils';
import { getBlindspotBudget, SPAPI_REFRESH_MINUTES } from '@/services/spapi-refresh-budget';
import { listDueSpApiBlindspots, listDueSpApiRefreshes } from '@/services/spapi-refresh-selection';
import { enqueueSpApiSyncQueueItems } from '@/services/spapi-sync-queue';

export type ReprocessStaleProductsResult = {
    didWork: boolean;
    staleProductCount: number;
    rankedQueued?: number;
    unrankedQueued?: number;
    enqueuedCount: number;
    errorMessage: string | null;
};

const reprocessStaleProductsJobDeps = {
    createEventLogSafe,
};

export async function reprocessStaleProducts(now = new Date()) {
    const ranked = await listDueSpApiRefreshes(now);
    const limit = await getBlindspotBudget(now, ranked.length);
    const unranked = await listDueSpApiBlindspots(now, limit);
    const staleProductCount = ranked.length + unranked.length;

    if (staleProductCount === 0) {
        return {
            didWork: false,
            staleProductCount: 0,
            enqueuedCount: 0,
            errorMessage: null,
        } satisfies ReprocessStaleProductsResult;
    }

    let rankedQueued = 0;
    try {
        rankedQueued = await enqueueSpApiSyncQueueItems(ranked);
        const unrankedQueued = await enqueueSpApiSyncQueueItems(unranked);
        const enqueuedCount = rankedQueued + unrankedQueued;

        return {
            didWork: true,
            staleProductCount,
            enqueuedCount,
            rankedQueued,
            unrankedQueued,
            errorMessage: null,
        } satisfies ReprocessStaleProductsResult;
    } catch (error) {
        console.error('[Reprocess Stale Products] Error adding products to queue:', error);

        return {
            didWork: true,
            staleProductCount,
            enqueuedCount: rankedQueued,
            rankedQueued,
            errorMessage:
                error instanceof Error ? error.message : 'Failed to enqueue stale products',
        } satisfies ReprocessStaleProductsResult;
    }
}

export const reprocessStaleProductsJob = defineJob('reprocess-stale-products', {
    persistSuccess: 'didWork',
})
    .input(z.record(z.string(), z.unknown()))
    .options({
        singletonKey: 'reprocess-stale-products',
    })
    .cron({
        cron: `*/${SPAPI_REFRESH_MINUTES} * * * *`,
        payload: {},
    })
    .work(async (job, signal, log) => {
        void signal;
        let outcome: 'completed' | 'failed' = 'completed';

        try {
            const result = await reprocessStaleProducts();

            if (result.errorMessage) {
                log(
                    'Failed to enqueue stale products',
                    {
                        staleProductCount: result.staleProductCount,
                        error: result.errorMessage,
                    },
                    'error'
                );
            } else if (result.didWork) {
                log('Queued stale products for reprocessing', {
                    staleProductCount: result.staleProductCount,
                    enqueuedCount: result.enqueuedCount,
                });
            }

            return result;
        } catch (error) {
            outcome = 'failed';
            await reprocessStaleProductsJobDeps.createEventLogSafe({
                level: 'error',
                status: 'failed',
                category: 'job',
                action: 'job.fatal',
                primitiveType: 'job',
                message: 'Fatal job failure in reprocess-stale-products.',
                detailsJson: {
                    error: getErrorMessage(error),
                    input: job.data,
                    source: 'reprocess_stale_products_job',
                },
                jobName: 'reprocess-stale-products',
                jobRunId: String(job.id),
                requestId: String(job.id),
            });
            throw error;
        } finally {
            log('Finished stale product reprocess job run', {
                jobId: job.id,
                outcome,
            });
        }
    });
