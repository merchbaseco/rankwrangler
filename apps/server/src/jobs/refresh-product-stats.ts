import type { PgBoss } from 'pg-boss';
import { z } from 'zod';
import { db } from '@/db/index';
import { hasPopulationCountSince, readProductStats, refreshProductStats } from '@/db/product-stats';
import { defineJob } from './job-router';

export const refreshProductStatsJob = defineJob('refresh-product-stats', {
    startupSummary:
        'queues and provider counts every five minutes, history tiers every 15 minutes, catalog hourly',
})
    .input(z.object({}))
    .queue({ policy: 'exclusive' })
    .interval({ everyMs: 5 * 60_000, payload: {} })
    .work(async () => {
        const observedAt = new Date();
        const stats = await readProductStats();
        const full = !stats || observedAt.getTime() - stats.observedAt.getTime() >= 60 * 60_000;
        const population =
            full ||
            !(await hasPopulationCountSince(
                db,
                new Date(observedAt.getTime() - 12 * 60_000),
                observedAt
            ));
        const mode = full ? 'full' : population ? 'population' : 'queues';
        const backlog = await db.transaction(tx => refreshProductStats(tx, observedAt, mode));
        return { observedAt: observedAt.toISOString(), population, backlog };
    });

export const sendMissingProductStatsRefresh = async (boss: PgBoss) => {
    const stats = await readProductStats();
    if (stats) {
        return `Hourly catalog snapshot (last counted ${stats.observedAt.toISOString()})`;
    }
    await boss.send(refreshProductStatsJob.jobName, {});
    return 'Hourly catalog snapshot (first count queued at startup)';
};
