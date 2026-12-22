import { sql } from 'drizzle-orm';
import { db } from './index';

export const deleteExpiredEventLogs = async (input: { before: Date; batchSize: number }) =>
    (
        await db.execute(sql`
            delete from event_logs where id in (
                select id from event_logs where occurred_at<${input.before.toISOString()}::timestamp
                limit ${input.batchSize})
            returning 1`)
    ).length;

export const deleteExpiredEventLogCounts = async (input: { before: Date }) =>
    (
        await db.execute(sql`
            delete from event_log_counts
            where bucket_start<${input.before.toISOString()}::timestamp
            returning 1`)
    ).length;
