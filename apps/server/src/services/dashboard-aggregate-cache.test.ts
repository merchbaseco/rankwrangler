import { describe, expect, it } from 'bun:test';
import { TRPCError } from '@trpc/server';
import { productSearchFacetsInput } from '@/api/product-search-input';
import { createAggregatePair } from './dashboard-aggregate-cache';

const at = new Date('2026-12-25T23:59:59Z');
const filters = productSearchFacetsInput.parse({ term: 'shirt' });
const plan = async () => 'sample' as const;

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

    it('keeps owners, filters, rank cutoffs and narrowed chart searches separate', async () => {
        let reads = 0;
        const read = createAggregatePair(plan, async () => ++reads);
        const narrowed = productSearchFacetsInput.parse({ term: 'shirt', niche: 'has' });
        await Promise.all([
            read('facets', filters, at, 'one'),
            read('seasonality', filters, at, 'two'),
            read('seasonality', { ...filters, excludeBrands: ['Other'] }, at, 'one'),
            read('seasonality', filters, new Date(at.getTime() + 1000), 'one'),
            read('facets', narrowed, at, 'one'),
            read('seasonality', narrowed, at, 'one'),
        ]);
        expect(reads).toBe(0);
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
