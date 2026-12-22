import { sql } from 'drizzle-orm';
import { check, integer, jsonb, pgTable, timestamp } from 'drizzle-orm/pg-core';

export const productSearchFacetSnapshot = pgTable(
    'product_search_facet_snapshot',
    {
        id: integer('id').primaryKey(),
        observedAt: timestamp('observed_at', { mode: 'date' }).notNull(),
        facets: jsonb('facets').$type<unknown>().notNull(),
    },
    table => ({
        singleton: check('product_search_facet_snapshot_singleton', sql`${table.id} = 1`),
    })
);
