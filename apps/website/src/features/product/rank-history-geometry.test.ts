import { describe, expect, test } from 'bun:test';
import { RANK_CHART_INSET, rankChartGeometry } from './rank-history-geometry';

const size = { height: 300, scale: 'log', width: 900 } as const;
const linear = { ...size, scale: 'linear' } as const;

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

    test('a linear axis starts at zero on the floor with even steps', () => {
        const geometry = rankChartGeometry(
            [
                { at: '2025-01-01T00:00:00Z', salesRank: 3_800_000 },
                { at: '2026-01-01T00:00:00Z', salesRank: 73_000 },
            ],
            linear
        );
        if (!geometry) throw new Error('expected a drawing');
        expect(geometry.yTicks.map(tick => tick.label)).toEqual(['0', '1M', '2M', '3M', '4M', '5M']);
        expect(geometry.yTicks[0]?.y).toBe(geometry.plot.bottom);
        expect(geometry.yTicks.at(-1)?.y).toBe(geometry.plot.top);
        const [oldest, latest] = geometry.points;
        expect(latest?.y).toBeGreaterThan(oldest?.y ?? 0);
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
});
