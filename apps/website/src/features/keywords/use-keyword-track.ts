import { api } from '@/lib/trpc';

export const useKeywordTrack = () => {
    const mutation = api.api.app.keywordTrack.useMutation();
    return {
        error: mutation.error,
        isPending: mutation.isPending,
        pendingTerm: mutation.isPending ? (mutation.variables?.term ?? null) : null,
        track: (term: string) => mutation.mutate({ term }),
    };
};
