import { describe, expect, it } from 'bun:test';
import { TRPCError } from '@trpc/server';
import { productSearchFacetsInput } from '@/api/product-search-input';
import { createAggregatePair, createSampleWarmup } from './dashboard-aggregate-cache';

const at = new Date('2026-12-25T23:59:59Z');
const filters = productSearchFacetsInput.parse({ term: 'shirt' });
const plan = async () => 'sample' as const;

it('warms pages once on return to the default dashboard and skips active sessions', () => {
    let reads = 0;
    const visit = createSampleWarmup(async () => { reads++; });
    visit(true, 0);
    visit(true, 1);
    visit(false, 600_000);
    visit(true, 600_001);
    expect(reads).toBe(1);
    visit(true, 900_001);
    visit(true, 900_002);
    expect(reads).toBe(2);
});

describe('Explore aggregate pairing', () => {
    it('combines only overlapping requests in either order, with no retained data', async () => {
        let reads = 0;
        const read = createAggregatePair(plan, async () => ++reads);
        const facets = () => read('facets', filters, at, 'one');
        const chart = () => read('seasonality', filters, at, 'one');
        expect(await Promise.all([chart(), facets()])).toEqual([1, 1]);
        expect(await facets()).toBeUndefined();
        expect(await chart()).toBeUndefined();
        expect(await Promise.all([facets(), chart()])).toEqual([2, 2]);
        expect(reads).toBe(2);
    });

    it('keeps owners, filters and rank cutoffs separate', async () => {
        let reads = 0;
        const read = createAggregatePair(plan, async () => ++reads);
        const narrowed = productSearchFacetsInput.parse({ term: 'shirt', niche: 'has' });
        await Promise.all([
            read('facets', filters, at, 'one'),
            read('seasonality', filters, at, 'two'),
            read('seasonality', { ...filters, excludeBrands: ['Other'] }, at, 'one'),
            read('seasonality', filters, new Date(at.getTime() + 1000), 'one'),
            read('facets', narrowed, at, 'one'),
        ]);
        expect(reads).toBe(0);
    });

    it('shares a cached plan across separate request callbacks without retaining results', async () => {
        let reads = 0;
        const read = createAggregatePair(plan, async () => ++reads);
        const first = read('facets', filters, at, 'one');
        await new Promise<void>(resolve => setImmediate(resolve));
        const second = read('seasonality', filters, at, 'one');
        expect(await Promise.all([first, second])).toEqual([1, 1]);
        expect(await read('facets', filters, at, 'one')).toBeUndefined();
    });

    it('shares filtered reads only when both populations use the repeatable sample', async () => {
        for (const grid of [{ niche: 'has' }, { published: 'last60d' }, { tiers: ['steady'] }]) {
            const input = productSearchFacetsInput.parse({ ...filters, ...grid });
            for (const base of ['sample', 'all'] as const) {
                for (const where of ['sample', 'all'] as const) {
                    let reads = 0;
                    const read = createAggregatePair(
                        async (_, __, filter) => (filter === 'base' ? base : where),
                        async () => ++reads
                    );
                    const facets = () => read('facets', input, at, 'one');
                    const chart = () => read('seasonality', input, at, 'one');
                    const shared = base === 'sample' && where === 'sample';
                    expect(await Promise.all([facets(), chart()])).toEqual(
                        shared ? [1, 1] : [undefined, undefined]
                    );
                    expect(await Promise.all([chart(), facets()])).toEqual(
                        shared ? [2, 2] : [undefined, undefined]
                    );
                    expect(reads).toBe(shared ? 2 : 0);
                }
            }
        }
    });

    it('lets each side plan independently if the narrowed plan fails', async () => {
        const input = productSearchFacetsInput.parse({ ...filters, niche: 'has' });
        const read = createAggregatePair(async (_, __, filter) => {
            if (filter === 'where') throw new Error('chart plan failed');
            return 'sample';
        }, async () => 1);
        expect(await Promise.all([
            read('seasonality', input, at, 'one'),
            read('facets', input, at, 'one'),
        ])).toEqual([undefined, undefined]);
    });

    it('frees a failed pair, falls back independently and respects overload rejection', async () => {
        let attempts = 0;
        const busy = new TRPCError({ code: 'SERVICE_UNAVAILABLE' });
        const read = createAggregatePair(plan, async () => {
            attempts++;
            if (attempts === 1) throw new Error('combined read failed');
            if (attempts === 2) throw busy;
            return attempts;
        });
        const both = () =>
            Promise.all([
                read('facets', filters, at, 'one'),
                read('seasonality', filters, at, 'one'),
            ]);
        expect(await both()).toEqual([undefined, undefined]);
        await expect(both()).rejects.toBe(busy);
        expect(await both()).toEqual([3, 3]);
    });
});
