export const DEV_SEED_UUID_PREFIX = 'de5eed00';

export const DEV_SEED_ASIN_PREFIX = 'B0DEV';

export const DEV_SEED_UUID_LIKE = `${DEV_SEED_UUID_PREFIX}-%`;

export const DEV_SEED_ASIN_LIKE = `${DEV_SEED_ASIN_PREFIX}%`;

export type DevSeedEntity =
    | 'product'
    | 'facetValue'
    | 'category'
    | 'historyImport'
    | 'catalogQuery'
    | 'catalogRun'
    | 'catalogResult'
    | 'operation'
    | 'dataset'
    | 'snapshot'
    | 'keyword'
    | 'eventLog'
    | 'jobExecution'
    | 'jobExecutionLog'
    | 'providerAttempt'
    | 'discoveryTarget'
    | 'standingObservation'
    | 'shortNameClaim'
    | 'explorationPass'
    | 'discoveryAttempt';

const ENTITY_LANES: Record<DevSeedEntity, number> = {
    product: 1,
    facetValue: 2,
    category: 3,
    historyImport: 5,
    catalogQuery: 6,
    catalogRun: 7,
    catalogResult: 8,
    operation: 9,
    dataset: 10,
    snapshot: 11,
    keyword: 12,
    eventLog: 13,
    jobExecution: 14,
    jobExecutionLog: 15,
    providerAttempt: 16,
    discoveryTarget: 17,
    standingObservation: 18,
    shortNameClaim: 19,
    explorationPass: 20,
    discoveryAttempt: 21,
};

const LANE_STRIDE = 100_000_000;

export type DevSeedIdMinter = (entity: DevSeedEntity) => string;

export const createIdMinter = (): DevSeedIdMinter => {
    const counters = new Map<DevSeedEntity, number>();

    return (entity: DevSeedEntity) => {
        const next = (counters.get(entity) ?? 0) + 1;
        counters.set(entity, next);
        const ordinal = ENTITY_LANES[entity] * LANE_STRIDE + next;
        return `${DEV_SEED_UUID_PREFIX}-0000-4000-8000-${ordinal.toString(16).padStart(12, '0')}`;
    };
};

export const mintSeedAsin = (index: number) =>
    `${DEV_SEED_ASIN_PREFIX}${index.toString().padStart(5, '0')}`;
