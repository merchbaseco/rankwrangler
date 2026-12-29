import { sql } from 'drizzle-orm';
import { check, integer, jsonb, pgTable, timestamp } from 'drizzle-orm/pg-core';

export interface ProviderCallCounts {
    provider: string;
    operation: string;
    calls1h: number;
    calls24h: number;
    throttled24h: number;
    errors24h: number;
    errorHours24h?: number;
}

export const productStats = pgTable(
    'product_stats',
    {
        id: integer('id').primaryKey(),
        observedAt: timestamp('observed_at', { mode: 'date' }).notNull(),
        products: integer('products').notNull(),
        merch: integer('merch').notNull(),
        new24h: integer('new_24h').notNull(),
        merchWithHistory: integer('merch_with_history').notNull(),
        merchAwaitingFirst: integer('merch_awaiting_first').notNull(),
        merchNotTracked: integer('merch_not_tracked').notNull(),
        merchMissingBsr: integer('merch_missing_bsr').notNull().default(0),
        spApiLt200k: integer('sp_api_lt_200k').notNull(),
        spApi200kTo500k: integer('sp_api_200k_to_500k').notNull(),
        spApi500kTo1m: integer('sp_api_500k_to_1m').notNull(),
        spApi1mTo3m: integer('sp_api_1m_to_3m').notNull(),
        spApiGte3m: integer('sp_api_gte_3m').notNull(),
        spApiNonAuto: integer('sp_api_non_auto').notNull(),
        historyTwiceDaily: integer('history_twice_daily').notNull(),
        historyDaily: integer('history_daily').notNull(),
        historyWeekly: integer('history_weekly').notNull(),
        historyBiweekly: integer('history_biweekly').notNull().default(0),
        keepaWaitingDaily: integer('keepa_waiting_daily').notNull().default(0),
        keepaWaitingWeekly: integer('keepa_waiting_weekly').notNull().default(0),
        keepaWaitingBiweekly: integer('keepa_waiting_biweekly').notNull().default(0),
        keepaOnDemand: integer('keepa_on_demand').notNull(),
        keepaMerchMissingBsr: integer('keepa_merch_missing_bsr').notNull(),
        keepaNonMerch: integer('keepa_non_merch').notNull(),
        historyOverdue: integer('history_overdue').notNull(),
        historyOldestOverdueAt: timestamp('history_oldest_overdue_at', { mode: 'date' }),
        providerCalls: jsonb('provider_calls').$type<ProviderCallCounts[]>().notNull(),
    },
    table => ({ singleton: check('product_stats_singleton', sql`${table.id} = 1`) })
);
