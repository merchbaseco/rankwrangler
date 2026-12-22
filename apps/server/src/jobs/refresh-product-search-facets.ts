import type { PgBoss } from 'pg-boss';
import { z } from 'zod';
import {
    readProductSearchFacetSnapshot,
    refreshProductSearchFacetSnapshot,
} from '@/db/product-search-facet-snapshot';
import { defineJob } from './job-router';

export const refreshProductSearchFacetsJob = defineJob('refresh-product-search-facets', {
    startupSummary: "every fifteen minutes; recounts Explore's default-view facets",
})
    .input(z.object({}))
    .queue({ policy: 'exclusive' })
    .interval({ everyMs: 15 * 60_000, payload: {} })
    .work(async () => await refreshProductSearchFacetSnapshot());

export const sendMissingProductSearchFacetsRefresh = async (boss: PgBoss) => {
    const snapshot = await readProductSearchFacetSnapshot();
    if (snapshot) {
        return `Default facets every fifteen minutes (last counted ${snapshot.observedAt.toISOString()})`;
    }
    await boss.send(refreshProductSearchFacetsJob.jobName, {});
    return 'Default facets every fifteen minutes (first count queued at startup)';
};
