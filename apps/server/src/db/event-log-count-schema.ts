import { sql } from 'drizzle-orm';
import {
    check,
    integer,
    pgTable,
    primaryKey,
    smallint,
    text,
    timestamp,
} from 'drizzle-orm/pg-core';

export const eventLogCounts = pgTable(
    'event_log_counts',
    {
        accountId: text('account_id').notNull(),
        bucketMinutes: smallint('bucket_minutes').notNull(),
        bucketStart: timestamp('bucket_start', { mode: 'date' }).notNull(),
        primitiveType: text('primitive_type').notNull(),
        level: text('level').notNull(),
        status: text('status').notNull(),
        count: integer('count').notNull(),
    },
    table => ({
        pk: primaryKey({
            name: 'event_log_counts_pk',
            columns: [
                table.accountId,
                table.bucketMinutes,
                table.bucketStart,
                table.primitiveType,
                table.level,
                table.status,
            ],
        }),
        bucketMinutesCheck: check(
            'event_log_counts_bucket_minutes_check',
            sql`${table.bucketMinutes} in (1, 30)`
        ),
    })
);

export const eventLogCountState = pgTable(
    'event_log_count_state',
    {
        id: integer('id').primaryKey(),
        foldedThrough: timestamp('folded_through', { mode: 'date' }).notNull(),
    },
    table => ({ singleton: check('event_log_count_state_singleton', sql`${table.id} = 1`) })
);
