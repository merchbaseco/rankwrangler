import { adminProcedure } from '@/api/trpc';
import { readDataHealth } from '@/db/data-health';
import { runBackground } from '@/db/index';
import { createSwrCache } from '@/utils/swr-cache';

const cached = createSwrCache<Awaited<ReturnType<typeof readDataHealth>>>({
    freshMs: 60_000,
    staleMs: 0,
    maxEntries: 1,
});

export const systemDataHealth = adminProcedure.query(() =>
    cached('data-health', () => runBackground(() => readDataHealth()))
);
