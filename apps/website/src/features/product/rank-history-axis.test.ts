import { describe, expect, test } from 'bun:test';
import { linearRankScale, tierBands, timeTicks } from './rank-history-axis';

describe('rank history tier bands', () => {
    test('each band is clipped to its own rank range inside the domain', () => {
        const bands = tierBands([3000, 30_000]);
        expect(bands.map(band => [band.tier, band.y1, band.y2])).toEqual([
            ['elite', 3000, 25_000],
            ['hot', 25_001, 30_000],
        ]);
    });
});

describe('rank history time ticks', () => {
    test('thins months on the calendar so January stays', () => {
        const ticks = timeTicks(Date.parse('2022-11-01T00:00:00Z'), Date.parse('2026-10-30T00:00:00Z'));
        const months = ticks.map(tick => new Date(tick).getUTCMonth());
        expect(ticks.length).toBeLessThanOrEqual(13);
        expect(new Set(months)).toEqual(new Set([0, 6]));
    });
});

describe('rank history linear axis', () => {
    test('runs from zero to a whole step above the worst rank', () => {
        expect(linearRankScale([12_000, 180_000])).toEqual({
            domain: [0, 200_000],
            ticks: [0, 50_000, 100_000, 150_000, 200_000],
        });
    });
});
