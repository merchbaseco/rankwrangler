import { env } from '@/config/env';
import { createDatabaseUrl } from './database-connection';

// WARNING: pg-boss and operator work need a direct session; transaction pooling breaks that.
export const buildDatabaseUrl = () => createDatabaseUrl(env);
