import { keywordFacetsInput, parseKeywordFilters } from '@/features/keywords/keyword-filters';
import { api } from '@/lib/trpc';

const graduated = keywordFacetsInput(parseKeywordFilters(new URLSearchParams()));

export const useKeywordOverview = () => {
    const stages = api.api.app.keywordDirectoryCounts.useQuery(
        { heat: 'all' },
        { refetchInterval: 60_000, refetchOnWindowFocus: false }
    );
    const facets = api.api.app.keyword.directoryFacets.useQuery(graduated, {
        refetchInterval: 60_000,
        refetchOnWindowFocus: false,
    });
    return { facets: facets.data ?? null, stages: stages.data ?? null };
};
