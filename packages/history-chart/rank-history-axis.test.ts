import { describe, expect, test } from 'bun:test';
import { tierBands, timeTicks } from './rank-history-axis';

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
        const ticks = timeTicks(
            Date.parse('2022-11-01T00:00:00Z'),
            Date.parse('2026-10-30T00:00:00Z')
        );
        const months = ticks.map(tick => new Date(tick).getUTCMonth());
        expect(ticks.length).toBeLessThanOrEqual(13);
        expect(new Set(months)).toEqual(new Set([0, 6]));
    });

    test('a tighter cap thins the months further', () => {
        const ticks = timeTicks(
            Date.parse('2025-01-15T00:00:00Z'),
            Date.parse('2026-01-15T00:00:00Z'),
            4
        );
        expect(ticks.map(tick => new Date(tick).getUTCMonth())).toEqual([3, 6, 9, 0]);
    });

    test('a short span keeps every week unless the cap is tight', () => {
        const start = Date.parse('2026-01-01T00:00:00Z');
        const end = start + 30 * 86_400_000;
        expect(timeTicks(start, end)).toHaveLength(4);
        expect(timeTicks(start, end, 2)).toHaveLength(2);
    });
});
