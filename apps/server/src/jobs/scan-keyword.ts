import { z } from 'zod';
import { syncRunningGate } from '@/db/provider-gates';
import { scanKeywordPage } from '@/services/keyword-discovery';
import { defineJob } from './job-router';
import { keywordQueueOptions, keywordQueues, scanPriority } from './keyword-job-queues';

export const scanKeywordJob = defineJob(keywordQueues.scan, {
    persistSuccess: 'didWork',
    startupSummary: 'one SP-API keyword page per job, 4 at once, paced by the Catalog limiter',
})
    .input(z.object({ targetId: z.string().uuid() }))
    .queue(keywordQueueOptions)
    .gate(syncRunningGate, { concurrency: 4 })
    .work(async job => {
        const result = await scanKeywordPage(job.data.targetId);
        switch (result.kind) {
            case 'scanned':
                return {
                    ...result,
                    followup: result.continues
                        ? { at: new Date(), priority: scanPriority.depth }
                        : null,
                };
            case 'paused':
                return { ...result, followup: { at: new Date() } };
            case 'retry':
                return { ...result, followup: { at: result.retryAt, priority: scanPriority.depth } };
            case 'notDue':
            case 'lostClaim':
                return result;
            default:
                return assertNever(result);
        }
    });

const assertNever = (value: never): never => {
    throw new Error(`Unhandled keyword scan result: ${JSON.stringify(value)}`);
};
