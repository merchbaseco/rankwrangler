import { and, isNull, lte, or, sql } from 'drizzle-orm';
import { operations } from './ops-schema';

const LEASE_MS = 5 * 60_000;

export const catalogWorkDue = (now: Date) =>
    and(
        or(
            isNull(operations.startedAt),
            lte(operations.startedAt, new Date(now.getTime() - LEASE_MS))
        ),
        sql`exists (select 1 from catalog_queries q where q.id = (case when ${operations.type}='catalogSearch' then ${operations.targetKey}::uuid end)
        and (q.next_refresh_attempt_at is null or q.next_refresh_attempt_at <= ${now.toISOString()}::timestamp))`
    );

export const catalogDispatchDue = (now: Date) =>
    and(
        catalogWorkDue(now),
        or(
            isNull(operations.dispatchedAt),
            lte(operations.dispatchedAt, new Date(now.getTime() - LEASE_MS))
        )
    );
