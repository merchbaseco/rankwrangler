import { sql } from 'drizzle-orm';
import { db } from './index';

interface ExpiredEventLogs {
    before: Date;
    batchSize: number;
}

// WARNING: every event_logs index leads with account_id; without it this scans the whole table
export const expiredEventLogsDelete = ({ before, batchSize }: ExpiredEventLogs) => sql`
    delete from event_logs where id in (
        select id from event_logs
        where account_id='global' and occurred_at<${before.toISOString()}::timestamp
        order by occurred_at
        limit ${batchSize})
    returning 1`;

export const deleteExpiredEventLogs = async (input: ExpiredEventLogs) =>
    (await db.execute(expiredEventLogsDelete(input))).length;

export const deleteExpiredEventLogCounts = async (input: { before: Date }) =>
    (
        await db.execute(sql`
            delete from event_log_counts
            where bucket_start<${input.before.toISOString()}::timestamp
            returning 1`)
    ).length;
