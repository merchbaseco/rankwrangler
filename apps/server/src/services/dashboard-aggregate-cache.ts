import type { ProductSearchFacetsInput } from '@/api/product-search-input';
import { TRPCError } from '@trpc/server';
import { hasGridFilters, type ProductScope } from '@/db/product-search-scope';
import { lastKeepaMinuteAt } from './keepa-history-series';

type Request = 'facets' | 'seasonality';
type Pending<T> = {
    request: Request;
    paired: boolean;
    result: Promise<T | undefined>;
};

export const createAggregatePair = <T>(
    plan: (input: ProductSearchFacetsInput, at: Date, filter: 'base') => Promise<ProductScope>,
    readCombined: (
        input: ProductSearchFacetsInput,
        at: Date,
        owner: string,
        scope: ProductScope
    ) => Promise<T>
) => {
    const pending = new Map<string, Pending<T>>();

    return async (request: Request, input: ProductSearchFacetsInput, at: Date, owner: string) => {
        if (!input.term || hasGridFilters(input)) return undefined;
        const key = JSON.stringify([owner, input, lastKeepaMinuteAt(at)]);
        const existing = pending.get(key);
        if (existing) {
            if (existing.request !== request) existing.paired = true;
            return existing.result;
        }
        const entry: Pending<T> = {
            request,
            paired: false,
            result: plan(input, at, 'base')
                .finally(() => pending.delete(key))
                .then(async scope => {
                    if (!entry.paired) return undefined;
                    try {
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
