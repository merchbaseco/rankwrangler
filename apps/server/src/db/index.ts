import { AsyncLocalStorage } from 'node:async_hooks';
import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import { createDatabaseConnectionOptions } from '@/config/database-connection';
import { env } from '@/config/env';
import * as schema from './schema';

// WARNING: postgres.js pipelines behind busy connections; one shared pool lets job transactions delay dashboard reads
// WARNING: PlanetScale PgBouncer takes protocol-level prepared statements; unprepared costs a second round trip
const connect = (max: number, prepare: boolean) =>
    drizzle(
        postgres({
            ...createDatabaseConnectionOptions(env, 'application'),
            prepare,
            max,
            idle_timeout: 10000,
            max_lifetime: 30000,
            onnotice: process.env.NODE_ENV === 'development' ? console.log : undefined,
        }),
        { schema, logger: process.env.NODE_ENV === 'development' }
    );
// WARNING: keep pools small: PgBouncer shares the database's 25 connections with pg-boss, doubled in a deploy
const background = connect(5, false);
const interactive = connect(3, true);
const interactiveScope = new AsyncLocalStorage<true>();

export const runInteractive = <T>(work: () => T) => interactiveScope.run(true, work);

export const runBackground = <T>(work: () => T) => interactiveScope.exit(work);

export const db: typeof background = new Proxy(background, {
    get: (_target, property) => {
        const current = interactiveScope.getStore() ? interactive : background;
        const value = Reflect.get(current, property, current);
        return typeof value === 'function' ? value.bind(current) : value;
    },
});

export type Database = typeof db;

export const testConnection = async () => {
    try {
        await db.execute('SELECT 1');
        console.log('[Database] Connection established successfully.');
        return true;
    } catch (error) {
        console.error('[Database] Unable to connect:', error);
        throw error;
    }
};
