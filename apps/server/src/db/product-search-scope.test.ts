import { describe, expect, it } from 'bun:test';
import { productSearchFacetsInput } from '@/api/product-search-input';
import { createScopeReader } from './product-search-scope';

const now = new Date('2026-12-25T22:00:00Z');
const camping = productSearchFacetsInput.parse({ term: 'camping' });

describe('Explore aggregate planning', () => {
    it('shares the same plan for concurrent counts and chart reads only on matching filters', async () => {
        let plans = 0;
        const read = createScopeReader(async () => {
            plans++;
            return 'all';
        });
        await Promise.all([
            read(camping, now, 'where'),
            read({ ...camping }, now, 'base'),
            read({ ...camping, tiers: ['elite'] }, now, 'base'),
        ]);
        expect(plans).toBe(1);
        await read({ ...camping, term: 'hiking' }, now, 'base');
        await read({ ...camping, brands: ['Test'] }, now, 'where');
        await read({ ...camping, marketplaceId: 'other' }, now, 'base');
        expect(plans).toBe(4);
    });

    it('plans chart filters independently of the broader sidebar population', async () => {
        const read = createScopeReader(async (_input, _now, filter) =>
            filter === 'base' ? 'sample' : 'all'
        );
        for (const grid of [{ niche: 'has' }, { tiers: ['hot'] }, { published: 'last60d' }]) {
            const input = productSearchFacetsInput.parse({ ...camping, ...grid });
            expect(await read(input, now, 'base')).toBe('sample');
            expect(await read(input, now, 'where')).toBe('all');
        }
    });

    it('replans a publication window when the UTC date changes', async () => {
        let plans = 0;
        const read = createScopeReader(async () => {
            plans++;
            return 'all';
        });
        const input = productSearchFacetsInput.parse({ published: 'last60d' });
        await read(input, now, 'where');
        await read(input, new Date('2026-12-25T23:59:59Z'), 'where');
        expect(plans).toBe(1);
        await read(input, new Date('2026-12-26T00:00:00Z'), 'where');
        expect(plans).toBe(2);
    });

    it('does not reuse failed plans', async () => {
        let failed = false;
        const read = createScopeReader(async () => {
            if (failed) return 'sample';
            failed = true;
            throw new Error('planning failed');
        });
        await expect(read(camping, now, 'base')).rejects.toThrow('planning failed');
        expect(await read(camping, now, 'where')).toBe('sample');
    });
});
