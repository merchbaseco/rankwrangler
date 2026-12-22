import { keepPreviousData } from '@tanstack/react-query';
import { useMemo } from 'react';
import { api } from '@/lib/trpc';
import type { EventLogLevel, EventLogStatus, EventLogTypeFilter } from './log-model';
import { useEventLogCreated } from './use-event-log-created';

const pageSize = 100;

export interface EventLogFilters {
    readonly levels: readonly EventLogLevel[];
    readonly search: string;
    readonly since?: string;
    readonly statuses: readonly EventLogStatus[];
    readonly type: EventLogTypeFilter;
}

export const useEventLogs = (filters: EventLogFilters, isLive: boolean) => {
    const { levels, search, since, statuses, type } = filters;
    const input = useMemo(
        () => ({
            levels: levels.length > 0 ? [...levels] : undefined,
            limit: pageSize,
            primitiveTypes: type === 'all' ? undefined : [type],
            search: search.length > 0 ? search : undefined,
            since,
            statuses: statuses.length > 0 ? [...statuses] : undefined,
        }),
        [levels, search, since, statuses, type]
    );

    useEventLogCreated(isLive);
    const query = api.api.app.eventLogs.useInfiniteQuery(input, {
        getNextPageParam: lastPage => lastPage.nextCursor ?? undefined,
        placeholderData: keepPreviousData,
        refetchOnWindowFocus: false,
        staleTime: Number.POSITIVE_INFINITY,
    });

    const logs = useMemo(() => query.data?.pages.flatMap(page => page.items) ?? [], [query.data]);

    return { logs, query };
};
