import type { PgBoss } from 'pg-boss';
import { z } from 'zod';
import { registerBrandAnalyticsTrials } from '@/db/brand-analytics-trials';
import { alwaysOpenGate } from '@/db/provider-gates';
import { defineJob } from './job-router';
import { keywordQueueOptions, keywordQueues } from './keyword-job-queues';

export const registerBrandAnalyticsKeywordsJob = defineJob(keywordQueues.brandAnalyticsKeywords, {
    persistSuccess: 'didWork',
    startupSummary: 'lists imported Brand Analytics searches as keywords in batches after import',
})
    .input(z.object({}))
    .queue(keywordQueueOptions)
    .gate(alwaysOpenGate)
    .work(async () => {
        const registered = await registerBrandAnalyticsTrials(registrationBatch);
        return {
            didWork: registered > 0,
            registered,
            followup: registered === registrationBatch ? { at: new Date() } : null,
        };
    });

export const queueBrandAnalyticsKeywords = (boss: Pick<PgBoss, 'send'>) =>
    boss.send(keywordQueues.brandAnalyticsKeywords, {}, { singletonKey: registrationKey });

const registrationBatch = 2000;
const registrationKey = 'brand-analytics-keywords';
