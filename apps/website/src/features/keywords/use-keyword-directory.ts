import { keepPreviousData } from '@tanstack/react-query';
import { useMemo } from 'react';
import { api } from '@/lib/trpc';
import { type KeywordFilters, keywordDirectoryInput } from './keyword-filters';
import type { RankedKeywordRow } from './keyword-model';
import { useKeywordDirectoryChanged } from './use-keyword-directory-changed';
import { useKeywordDirectoryDueRefresh } from './use-keyword-directory-due-refresh';

export const useKeywordDirectory = (filters: KeywordFilters) => {
    const input = useMemo(() => keywordDirectoryInput(filters), [filters]);
    useKeywordDirectoryChanged(input);
    const query = api.api.app.keywordDirectory.useQuery(input, {
        placeholderData: keepPreviousData,
        refetchOnWindowFocus: false,
        staleTime: 30_000,
    });
    const items = query.data?.items ?? emptyRows;
    useKeywordDirectoryDueRefresh(input, items);
    const offset = (filters.page - 1) * filters.pageSize;
    const rows = useMemo<RankedKeywordRow[]>(
        () => items.map((item, index) => ({ ...item, position: offset + index + 1 })),
        [items, offset]
    );
    return {
        error: query.error,
        isLoading: query.isLoading,
        refetch: query.refetch,
        rows,
        total: query.data?.total ?? null,
    };
};

const emptyRows: never[] = [];
