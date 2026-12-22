import type {
    catalogQueries,
    catalogSearchResults,
    catalogSearchRuns,
    discoveryTargets,
    eventLogs,
    jobExecutionLogs,
    jobExecutions,
    keepaCategories,
    keywordAutocomplete,
    keywordDiscoveryAttempts,
    keywordExplorationPasses,
    keywordProducts,
    keywordStandingObservations,
    operations,
    productFacets,
    productFacetValues,
    productHistoryImports,
    productHistorySeries,
    productShortNames,
    products,
    providerAttempts,
} from '@/db/schema';
import type { DevSeedIdMinter } from '@/dev-seed/identity';
import type { SeededRandom } from '@/dev-seed/random';

export interface DevSeedOptions {
    readonly seed: string;
    readonly now: Date;
    readonly productCount: number;
    readonly dayCount: number;
    readonly queryCount: number;
}

export interface DevSeedPlan {
    readonly marketplaceId: string;
    readonly options: DevSeedOptions;
    readonly catalogQueries: readonly (typeof catalogQueries.$inferInsert)[];
    readonly catalogSearchResults: readonly (typeof catalogSearchResults.$inferInsert)[];
    readonly catalogSearchRuns: readonly (typeof catalogSearchRuns.$inferInsert)[];
    readonly discoveryTargets: readonly (typeof discoveryTargets.$inferInsert)[];
    readonly eventLogs: readonly (typeof eventLogs.$inferInsert)[];
    readonly jobExecutionLogs: readonly (typeof jobExecutionLogs.$inferInsert)[];
    readonly jobExecutions: readonly (typeof jobExecutions.$inferInsert)[];
    readonly keepaCategories: readonly (typeof keepaCategories.$inferInsert)[];
    readonly keywordAutocomplete: readonly (typeof keywordAutocomplete.$inferInsert)[];
    readonly keywordDiscoveryAttempts: readonly (typeof keywordDiscoveryAttempts.$inferInsert)[];
    readonly keywordExplorationPasses: readonly (typeof keywordExplorationPasses.$inferInsert)[];
    readonly keywordProducts: readonly (typeof keywordProducts.$inferInsert)[];
    readonly keywordStandingObservations: readonly (typeof keywordStandingObservations.$inferInsert)[];
    readonly operations: readonly (typeof operations.$inferInsert)[];
    readonly productFacetValues: readonly (typeof productFacetValues.$inferInsert)[];
    readonly productFacets: readonly (typeof productFacets.$inferInsert)[];
    readonly productHistoryImports: readonly (typeof productHistoryImports.$inferInsert)[];
    readonly productHistorySeries: readonly (typeof productHistorySeries.$inferInsert)[];
    readonly products: readonly (typeof products.$inferInsert)[];
    readonly productShortNames: readonly (typeof productShortNames.$inferInsert)[];
    readonly providerAttempts: readonly (typeof providerAttempts.$inferInsert)[];
}

export const DEV_SEED_TABLE_KEYS = [
    'keepaCategories',
    'products',
    'productShortNames',
    'productFacetValues',
    'productFacets',
    'productHistoryImports',
    'productHistorySeries',
    'catalogQueries',
    'operations',
    'catalogSearchRuns',
    'catalogSearchResults',
    'discoveryTargets',
    'keywordProducts',
    'keywordStandingObservations',
    'keywordExplorationPasses',
    'keywordDiscoveryAttempts',
    'keywordAutocomplete',
    'jobExecutions',
    'jobExecutionLogs',
    'eventLogs',
    'providerAttempts',
] as const satisfies readonly (keyof DevSeedPlan)[];

export type DevSeedTableKey = (typeof DEV_SEED_TABLE_KEYS)[number];

export type PlanRows<K extends DevSeedTableKey> = DevSeedPlan[K] extends readonly (infer Row)[]
    ? Row[]
    : never;

export const summarizePlan = (plan: DevSeedPlan): Record<DevSeedTableKey, number> =>
    Object.fromEntries(DEV_SEED_TABLE_KEYS.map(key => [key, plan[key].length])) as Record<
        DevSeedTableKey,
        number
    >;

export interface SeedProduct {
    readonly id: string;
    readonly asin: string;
    readonly title: string;
    readonly rootCategoryId: number;
    readonly rootCategoryBsr: number | null;
    readonly currentNewPrice: number;
    readonly keepaFetchedAt: Date;
    readonly demand: number;
    readonly hasHistory: boolean;
    readonly launchedAt: Date;
    readonly audiences: readonly string[];
}

export interface BuilderContext {
    readonly random: SeededRandom;
    readonly now: Date;
    readonly marketplaceId: string;
    readonly options: DevSeedOptions;
    readonly mintId: DevSeedIdMinter;
}
