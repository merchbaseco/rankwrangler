import { describe, expect, test } from 'bun:test';
import { RANK_CHART_INSET, rankChartGeometry } from './rank-history-geometry';

const size = { height: 300, scale: 'fit', width: 900 } as const;
const tiers = { ...size, scale: 'tiers' } as const;

describe('rank chart geometry', () => {
    test('sinks for a better rank and spans the plot in time', () => {
        const geometry = rankChartGeometry(
            [
                { at: '2025-01-01T00:00:00Z', salesRank: 400_000 },
                { at: '2025-06-01T00:00:00Z', salesRank: 9_000 },
                { at: '2026-01-01T00:00:00Z', salesRank: 60_000 },
            ],
            size
        );
        if (!geometry) throw new Error('expected a drawing');
        const [oldest, best, latest] = geometry.points;
        expect(oldest?.x).toBe(RANK_CHART_INSET.left);
        expect(latest?.x).toBe(size.width - RANK_CHART_INSET.right);
        expect(best?.y).toBeGreaterThan(latest?.y ?? 0);
        expect(latest?.y).toBeGreaterThan(oldest?.y ?? 0);
        expect(geometry.best).toBe(1);
        expect(geometry.area.endsWith('Z')).toBe(true);
    });

    test('stacks the tier bands up from the best and labels the year in January', () => {
        const geometry = rankChartGeometry(
            [
                { at: '2024-11-01T00:00:00Z', salesRank: 2_000 },
                { at: '2026-10-01T00:00:00Z', salesRank: 2_000_000 },
            ],
            size
        );
        if (!geometry) throw new Error('expected a drawing');
        expect(geometry.bands.map(band => band.tier)).toEqual([
            'elite',
            'hot',
            'strong',
            'steady',
            'slow',
        ]);
        for (const [index, band] of geometry.bands.slice(1).entries()) {
            const below = geometry.bands[index];
            expect(band.y + band.height).toBeCloseTo(below?.y ?? 0, 1);
        }
        expect(geometry.xTicks.map(tick => tick.label)).toContain('2026');
    });

    test('draws one sample flat across and nothing without a rank', () => {
        const flat = rankChartGeometry([{ at: '2026-10-01T00:00:00Z', salesRank: 5_000 }], size);
        expect(flat?.points).toHaveLength(1);
        expect(flat?.line).toMatch(/^M44\.0 [\d.]+ L832\.0 [\d.]+$/);
        expect(rankChartGeometry([{ at: '2026-10-01T00:00:00Z', salesRank: 0 }], size)).toBeNull();
    });

    test('the tier axis is the same for every product, an equal band per tier', () => {
        const draw = (ranks: number[]) =>
            rankChartGeometry(
                ranks.map((salesRank, index) => ({
                    at: `2026-0${index + 1}-01T00:00:00Z`,
                    salesRank,
                })),
                tiers
            );
        const wide = draw([3_800_000, 73_000]);
        const narrow = draw([200_000, 40_000]);
        if (!(wide && narrow)) throw new Error('expected drawings');
        expect(wide.yTicks).toEqual(narrow.yTicks);
        expect(wide.yTicks.map(tick => tick.label)).toEqual(['25K', '100K', '300K', '1M', '5M+']);
        expect(wide.yTicks.at(-1)?.y).toBe(wide.plot.top);
        const heights = wide.bands.map(band => band.height);
        for (const height of heights) {
            expect(height).toBeCloseTo(heights[0] ?? 0, 0);
        }
        const [, latest] = wide.points;
        const [, latestNarrow] = narrow.points;
        expect(latestNarrow?.y).toBeGreaterThan(latest?.y ?? 0);
    });

    test('the tier axis pins ranks past its floor and ceiling to the edges', () => {
        const geometry = rankChartGeometry(
            [
                { at: '2026-01-01T00:00:00Z', salesRank: 12_000_000 },
                { at: '2026-02-01T00:00:00Z', salesRank: 400 },
            ],
            tiers
        );
        if (!geometry) throw new Error('expected a drawing');
        const [worst, best] = geometry.points;
        expect(worst?.y).toBe(geometry.plot.top);
        expect(best?.y).toBe(geometry.plot.bottom);
    });

    test('names a tier band only when it is tall enough', () => {
        const geometry = rankChartGeometry(
            [
                { at: '2025-01-01T00:00:00Z', salesRank: 3000 },
                { at: '2026-01-01T00:00:00Z', salesRank: 18_000 },
            ],
            size
        );
        if (!geometry) throw new Error('expected a drawing');
        const [elite, hot] = geometry.bands;
        expect(elite?.label).toBe(true);
        expect(hot?.label).toBe(false);
    });

    test('colors each stretch of time by the tier the rank held, merging repeats', () => {
        const geometry = rankChartGeometry(
            [
                { at: '2026-01-01T00:00:00Z', salesRank: 2_000_000 },
                { at: '2026-02-01T00:00:00Z', salesRank: 3_000_000 },
                { at: '2026-03-01T00:00:00Z', salesRank: 60_000 },
                { at: '2026-04-01T00:00:00Z', salesRank: 400_000 },
            ],
            tiers
        );
        if (!geometry) throw new Error('expected a drawing');
        const xs = geometry.points.map(point => point.x);
        expect(geometry.runs).toEqual([
            { tier: 'slow', x0: xs[0], x1: xs[2] },
            { tier: 'hot', x0: xs[2], x1: xs[3] },
            { tier: 'steady', x0: xs[3], x1: xs[3] },
        ]);
    });
});
