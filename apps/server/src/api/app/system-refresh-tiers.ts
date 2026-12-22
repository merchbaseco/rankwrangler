import { adminProcedure } from '@/api/trpc';
import { readProductStats } from '@/db/product-stats';
import {
    getKeepaRefreshPolicyBuckets,
    getSpApiRefreshPolicyBuckets,
} from '@/services/admin-refresh-policy-buckets';

export const systemRefreshTiers = adminProcedure.query(async () => {
    const stats = await readProductStats();
    return {
        countedAt: stats?.observedAt.toISOString() ?? null,
        keepa: stats ? getKeepaRefreshPolicyBuckets(stats) : [],
        spApi: stats ? getSpApiRefreshPolicyBuckets(stats) : [],
    };
});
