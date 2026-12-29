import { sql } from 'drizzle-orm';
import { db } from './index';
import type { RefreshBacklog } from './product-stats';

export const readDataHealth = async (now = new Date()) => {
    const at = sql`${now.toISOString()}::timestamp`;
    const [row] = await db.execute<{
        backlog: RefreshBacklog | null;
        countedAt: string | null;
        snapshotAt: string | null;
        rechecks: number | null;
        ranked: number | null;
        repeatFailures: number;
        cutouts: { attempts: number; errors: number };
    }>(sql`
        with snapshots as (
            select output, started_at from job_executions
            where job_name = 'refresh-product-stats' and status = 'success'
                and started_at > ${at} - interval '24 hours' and started_at <= ${at}
        ), latest as (
            select output from snapshots where output ? 'backlog' order by started_at desc limit 1
        )
        select
            (select output->'backlog' from latest) backlog,
            (select output->>'observedAt' from latest) "countedAt",
            (select output->>'observedAt' from snapshots order by started_at desc limit 1) "snapshotAt",
            sum((output->>'unrankedRechecks')::int)::int rechecks,
            sum((output->>'newlyRanked')::int)::int ranked,
            (select json_build_object('attempts', count(*), 'errors', count(*) filter (where is_error))
                from provider_attempts
                where provider = 'cloudflare' and operation = 'cloudflare.cutout.transform'
                    and attempted_at > ${at} - interval '7 days' and attempted_at <= ${at}) cutouts,
            (select count(*)::int from keepa_history_refresh_queue where attempt_count >= 2) "repeatFailures"
        from job_executions
        where job_name = 'process-spapi-sync-queue' and status = 'success'
            and started_at > ${at} - interval '24 hours' and started_at <= ${at}
            and output ? 'unrankedRechecks' and output ? 'newlyRanked'
    `);
    return { ...row, observedAt: now.toISOString() };
};
