import { z } from 'zod';
import { productFacetKeys } from '@/services/product-facet-taxonomy';

export const keywordStages = ['graduated', 'trial', 'dropped', 'untracked'] as const;
export const keywordFreshness = ['live', 'needsSync', 'syncing'] as const;
const workKey = z.tuple([
    z.number(),
    z.number(),
    z.number(),
    z.number(),
    z.number(),
    z.number(),
    z.string().uuid(),
]);
export const keywordDirectoryCursor = z.object({
    key: workKey,
    asOf: z.string().datetime(),
    sort: z.enum(['work', 'newest']),
});
export const keywordDirectoryFilters = z.object({
    search: z.string().trim().max(200).optional(),
    heat: z.enum(['all', 'hot', 'warm', 'cold', 'unrated']).default('all'),
});
export const keywordDirectoryInput = keywordDirectoryFilters.extend({
    sort: z.enum(['work', 'newest']).default('work'),
    stage: z.enum(['all', ...keywordStages]).default('graduated'),
    freshness: z.enum(['all', ...keywordFreshness]).default('all'),
    limit: z.number().int().min(1).max(100).default(50),
    cursor: keywordDirectoryCursor.optional(),
});

export const appKeywordDirectorySorts = [
    'work',
    'newest',
    'score',
    'medianBsr',
    'fresh',
    'merch',
] as const;
const appKeywordDirectoryCursor = keywordDirectoryCursor.extend({
    sort: z.enum(appKeywordDirectorySorts),
});
export const keywordDirectoryHeats = ['hot', 'warm', 'cold'] as const;

const appKeywordDirectoryFilters = {
    heat: z.array(z.enum(keywordDirectoryHeats)).max(keywordDirectoryHeats.length).default([]),
    stage: z.array(z.enum(keywordStages)).max(keywordStages.length).default([]),
    freshness: z.array(z.enum(keywordFreshness)).max(keywordFreshness.length).default([]),
    shelfElite: z.enum(['has', 'none']).optional(),
    merch: z.enum(['tracked', 'none']).optional(),
    facet: z.enum(productFacetKeys).optional(),
};
export const appKeywordDirectoryInput = keywordDirectoryInput.extend({
    sort: z.enum(appKeywordDirectorySorts).default('work'),
    cursor: appKeywordDirectoryCursor.optional(),
    ...appKeywordDirectoryFilters,
    page: z.number().int().min(1).max(10_000).optional(),
    pageSize: z.number().int().min(1).max(100).optional(),
});
export type AppKeywordDirectoryInput = z.infer<typeof appKeywordDirectoryInput>;

export const keywordDirectoryFacetsInput = appKeywordDirectoryInput.pick({
    search: true,
    heat: true,
    stage: true,
    freshness: true,
    shelfElite: true,
    merch: true,
    facet: true,
});
export type KeywordDirectoryFacetsInput = z.infer<typeof keywordDirectoryFacetsInput>;

type PublicKeywordDirectoryInput = z.infer<typeof keywordDirectoryInput>;
export type KeywordDirectoryReadInput = Omit<
    AppKeywordDirectoryInput,
    'heat' | 'stage' | 'freshness' | 'page' | 'pageSize'
> &
    Partial<Pick<AppKeywordDirectoryInput, 'page' | 'pageSize'>> & {
        heat: AppKeywordDirectoryInput['heat'] | PublicKeywordDirectoryInput['heat'];
        stage: AppKeywordDirectoryInput['stage'] | PublicKeywordDirectoryInput['stage'];
        freshness: AppKeywordDirectoryInput['freshness'] | PublicKeywordDirectoryInput['freshness'];
    };

export const keywordDirectoryView = appKeywordDirectoryCursor.omit({ key: true });
export type KeywordDirectoryView = z.infer<typeof keywordDirectoryView>;
