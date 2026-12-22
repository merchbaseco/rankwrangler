import { z } from 'zod';
import { foldEventLogCounts } from '@/db/event-log-count-fold';
import { defineJob } from './job-router';

export const foldEventLogCountsJob = defineJob('fold-event-log-counts', {
    persistSuccess: 'didWork',
    startupSummary: 'every minute; folds new events into the Status histogram counts',
})
    .input(z.object({}))
    .queue({ policy: 'exclusive' })
    .options({ retryLimit: 0 })
    .interval({ everyMs: 60_000, payload: {} })
    .work(async () => await foldEventLogCounts());
