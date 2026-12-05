import { describe, expect, test } from 'bun:test';
import { priceAt, priceSteps } from './price-steps';

const at = (iso: string) => Date.parse(`${iso}T00:00:00Z`);

// B0DN4WYS1T's Keepa history, trimmed: launched at $14.99, set to $19.99, on sale at $17.99
// under a $19.99 list price in September, back to full price, then cut to $16.95 outright.
const effective = [
    { at: at('2024-12-05'), cents: 1499 },
    { at: at('2024-12-08'), cents: 1999 },
    { at: at('2026-09-05'), cents: 1799 },
    { at: at('2026-09-28'), cents: 1999 },
    { at: at('2026-11-08'), cents: 1695 },
];
const list = [
    { at: at('2024-12-05'), cents: 1499 },
    { at: at('2024-12-08'), cents: 1999 },
    { at: at('2024-12-12'), cents: null },
    { at: at('2025-07-01'), cents: 1999 },
    { at: at('2026-11-08'), cents: 1695 },
];

describe('price steps', () => {
    test('reads a sale where the list price sits over the price, and a cut where it follows', () => {
        expect(priceSteps(effective, list)).toEqual([
            { effective: 1499, set: 1499, start: at('2024-12-05') },
            { effective: 1999, set: 1999, start: at('2024-12-08') },
            { effective: 1799, set: 1999, start: at('2026-09-05') },
            { effective: 1999, set: 1999, start: at('2026-09-28') },
            { effective: 1695, set: 1695, start: at('2026-11-08') },
        ]);
    });

    test('an out-of-stock gap has no price and a list price never undercuts it', () => {
        const steps = priceSteps(
            [
                { at: 1, cents: 2000 },
                { at: 2, cents: null },
                { at: 3, cents: 2000 },
            ],
            [{ at: 1, cents: 1500 }]
        );
        expect(steps).toEqual([
            { effective: 2000, set: 2000, start: 1 },
            { effective: null, set: null, start: 2 },
            { effective: 2000, set: 2000, start: 3 },
        ]);
    });

    test('finds the step in force at a time', () => {
        const steps = priceSteps(effective, list);
        expect(priceAt(steps, at('2026-09-10'))?.set).toBe(1999);
        expect(priceAt(steps, at('2026-09-10'))?.effective).toBe(1799);
        expect(priceAt(steps, at('2024-01-01'))).toBeNull();
    });
});
