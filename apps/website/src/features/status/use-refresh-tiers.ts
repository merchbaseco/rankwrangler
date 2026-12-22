import { api } from '@/lib/trpc';

export const useRefreshTiers = () =>
    api.api.app.system.refreshTiers.useQuery(undefined, {
        refetchInterval: 60_000,
        refetchIntervalInBackground: false,
        refetchOnWindowFocus: false,
        retry: false,
    });
