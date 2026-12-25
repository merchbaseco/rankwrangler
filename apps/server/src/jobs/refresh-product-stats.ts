import type { PgBoss } from 'pg-boss';
import { z } from 'zod';
import { db } from '@/db/index';
import { readProductStats, refreshProductStats } from '@/db/product-stats';
import { defineJob } from './job-router';

export const refreshProductStatsJob = defineJob('refresh-product-stats', {
    startupSummary: 'history and provider counts every five minutes, full catalog hourly',
})
    .input(z.object({}))
    .queue({ policy: 'exclusive' })
    .interval({ everyMs: 5 * 60_000, payload: {} })
    .work(async () => {
        const observedAt = new Date();
        const stats = await readProductStats();
        const full = !stats || observedAt.getTime() - stats.observedAt.getTime() >= 60 * 60_000;
        await db.transaction(tx => refreshProductStats(tx, observedAt, full));
        return { observedAt: observedAt.toISOString() };
    });

export const sendMissingProductStatsRefresh = async (boss: PgBoss) => {
    const stats = await readProductStats();
    if (stats) {
        return `Hourly catalog snapshot (last counted ${stats.observedAt.toISOString()})`;
    }
    await boss.send(refreshProductStatsJob.jobName, {});
    return 'Hourly catalog snapshot (first count queued at startup)';
};
