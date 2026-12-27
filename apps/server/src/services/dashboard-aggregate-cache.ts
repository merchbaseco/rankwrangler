import { setTimeout as delay } from 'node:timers/promises';
import type { ProductSearchFacetsInput } from '@/api/product-search-input';
import { TRPCError } from '@trpc/server';
import { hasGridFilters, type ProductScope } from '@/db/product-search-scope';
import { lastKeepaMinuteAt } from './keepa-history-series';

type Request = 'facets' | 'seasonality';
const PAIR_WAIT_MS = 15;
const SAMPLE_IDLE_MS = 5 * 60_000;

export const createSampleWarmup = (warm: () => Promise<void>) => {
    let lastRead = -Infinity;
    return (defaultView: boolean, now = performance.now()) => {
        const idle = now - lastRead >= SAMPLE_IDLE_MS;
        lastRead = now;
        if (defaultView && idle) {
            warm().catch(error => console.error('[Explore] Sample warm-up failed', error));
        }
    };
};

type Pending<T> = {
    request: Request;
    paired: boolean;
    result: Promise<T | undefined>;
};

export const createAggregatePair = <T>(
    plan: (input: ProductSearchFacetsInput, at: Date, filter: 'base' | 'where') => Promise<ProductScope>,
    readCombined: (
        input: ProductSearchFacetsInput,
        at: Date,
        owner: string,
        scope: ProductScope
    ) => Promise<T>
) => {
    const pending = new Map<string, Pending<T>>();

    return async (request: Request, input: ProductSearchFacetsInput, at: Date, owner: string) => {
        if (!input.term) return undefined;
        const key = JSON.stringify([owner, input, lastKeepaMinuteAt(at)]);
        const existing = pending.get(key);
        if (existing) {
            if (existing.request !== request) existing.paired = true;
            return existing.result;
        }
        const narrowed = hasGridFilters(input);
        const filter = narrowed && request === 'seasonality' ? 'where' : 'base';
        const entry: Pending<T> = {
            request,
            paired: false,
            result: plan(input, at, filter)
                .catch(error => {
                    if (!narrowed || error instanceof TRPCError) throw error;
                    return undefined;
                })
                .finally(async () => {
                    // WARNING: A cached plan can finish before the other HTTP request gets an event loop turn.
                    if (!entry.paired) await delay(PAIR_WAIT_MS);
                    pending.delete(key);
                })
                .then(async scope => {
                    if (!scope || !entry.paired) return undefined;
                    try {
                        if (narrowed) {
                            const other = filter === 'base' ? 'where' : 'base';
                            if (scope !== 'sample' || (await plan(input, at, other)) !== 'sample')
                                return undefined;
                        }
                        return await readCombined(input, at, owner, scope);
                    } catch (error) {
                        if (error instanceof TRPCError && error.code === 'SERVICE_UNAVAILABLE')
                            throw error;
                        console.error('[Explore] Combined query failed, reading separately', error);
                        return undefined;
                    }
                }),
        };
        pending.set(key, entry);
        return entry.result;
    };
};
