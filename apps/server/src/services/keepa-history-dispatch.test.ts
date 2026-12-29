import { describe, expect, test } from 'bun:test';
import { getKeepaHistoryDispatchBatchSize as batchSize } from '@/services/keepa-history-dispatch';

const capacity = {
    fresh: true,
    estimatedTokensLeft: 120,
    liveReserveTokens: 100,
    productCost: 1,
    interactiveWaiting: 0,
    rollingHour: [],
};

describe('Keepa history dispatch', () => {
    test('spends only whole product costs above the reserve and outstanding commitments', () => {
        expect(batchSize(capacity)).toBe(20);
        const rollingHour = [
            { workClass: 'head', attempts: 2, actualTokens: 10, reservedUnknownTokens: 10 },
            { workClass: 'history', attempts: 1, actualTokens: 0, reservedUnknownTokens: 1 },
        ];
        expect(batchSize({ ...capacity, productCost: 2, rollingHour })).toBe(4);
    });

    test('caps a full bucket at what one run saves within the dispatch hold', () => {
        expect(batchSize({ ...capacity, estimatedTokensLeft: 1200 })).toBe(300);
    });

    test('leaves queued work available when capacity is uncertain or live work is waiting', () => {
        for (const change of [
            { estimatedTokensLeft: 100 },
            { estimatedTokensLeft: -30 },
            { fresh: false },
            { productCost: null },
            { productCost: 0 },
            { interactiveWaiting: 1 },
        ])
            expect(batchSize({ ...capacity, ...change })).toBe(0);
    });
});
