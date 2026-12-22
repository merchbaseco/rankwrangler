import { sql } from 'drizzle-orm';
import { db } from './index';

// WARNING: keep state < 'active' below: it matches pg-boss's partial index, else reads scan completed history
export const countQueuedJobs = async (name: string) => {
    const [row] = await db.execute<{ queued: number }>(sql`
        select count(*)::int queued from pgboss.job where name=${name} and state < 'active'`);
    return row?.queued ?? 0;
};

export const promoteWaitingJobs = async (
    name: string,
    input: { from: number; to: number; waitingSince: Date }
) =>
    (
        await db.execute(sql`
            update pgboss.job set priority=${input.to}
            where name=${name} and state < 'active' and priority=${input.from}
                and created_on<${input.waitingSince.toISOString()}::timestamptz
            returning id`)
    ).length;
