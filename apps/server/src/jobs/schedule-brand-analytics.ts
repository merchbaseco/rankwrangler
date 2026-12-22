import { z } from 'zod';
import { scheduleBrandAnalytics } from '@/services/brand-analytics-scheduler';
import { defineJob } from './job-router';

export const scheduleBrandAnalyticsJob = defineJob('schedule-brand-analytics', {
    persistSuccess: 'didWork',
    startupSummary: 'every six hours; starts the weekly Brand Analytics import when due',
})
    .input(z.object({}))
    .queue({ policy: 'singleton' })
    .interval({ everyMs: 6 * 60 * 60_000, payload: {} })
    .work((_job, _signal, _log, { boss }) =>
        scheduleBrandAnalytics(boss)
    );
