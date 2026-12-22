import { PgBoss } from 'pg-boss';
import { buildDatabaseUrl } from '@/config/database-url';

// WARNING: The database allows 25 connections, 3 reserved; production held all 10 of pg-boss's default pool.
export const JOB_BOSS_POOL_SIZE = 5;

export const createJobBoss = () =>
    new PgBoss({
        connectionString: buildDatabaseUrl(),
        max: JOB_BOSS_POOL_SIZE,
        maintenanceIntervalSeconds: 3600,
    });
