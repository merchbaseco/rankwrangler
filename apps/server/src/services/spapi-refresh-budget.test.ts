import { describe, expect, it } from 'bun:test';
import { blindspotBudget } from './spapi-refresh-budget';

const healthy = { ranked: 400, calls: 420, errors: 0, queued: false, effectiveRps: 1.6 };

describe('unranked Amazon rechecks', () => {
    it('uses spare background calls only after ranked work, bounded by one run', () => {
        expect(blindspotBudget(healthy)).toBe(1400);
        expect(blindspotBudget({ ...healthy, ranked: 1500 })).toBe(500);
        expect(blindspotBudget({ ...healthy, ranked: 2000 })).toBe(0);
        expect(blindspotBudget({ ...healthy, calls: 718 })).toBe(390);
    });

    it('skips expansion under pressure or without evidence of spare capacity', () => {
        for (const change of [
            { queued: true },
            { calls: 0 },
            { errors: 1 },
            { effectiveRps: 0.5 },
        ]) {
            expect(blindspotBudget({ ...healthy, ...change })).toBe(350);
        }
    });
});
