import { TRPCError } from '@trpc/server';
import type { StoredProductSearchInput } from '@/api/product-search-input';
import { type ProductExtraColumn, searchStoredProducts } from '@/db/product-search';
import { recordProductSearchInterest } from '@/db/product-search-interest';
import { InvalidProductSearchCursorError } from '@/db/product-search-sort';

export const createProductSearch = <Extra = never>() => {
    const inFlight = new Map<string, ReturnType<typeof searchStoredProducts<Extra>>>();
    return async (
        input: StoredProductSearchInput,
        {
            recordInterest = true,
            extra,
            owner,
        }: {
            owner?: string;
            recordInterest?: boolean | 'background';
            extra?: ProductExtraColumn<Extra>;
        } = {}
    ) => {
        const key = JSON.stringify(input);
        try {
            let read = inFlight.get(key);
            if (!read) {
                read = searchStoredProducts(input, { extra, owner }).finally(() =>
                    inFlight.delete(key)
                );
                inFlight.set(key, read);
            }
            const results = await read;
            const coverage =
                input.cursor || (input.page ?? 1) > 1 || !recordInterest
                    ? null
                    : await recordProductSearchInterest(input, recordInterest === 'background');
            return { ...results, coverage };
        } catch (error) {
            if (error instanceof InvalidProductSearchCursorError) {
                throw new TRPCError({ code: 'BAD_REQUEST', message: error.message });
            }
            throw error;
        }
    };
};

export const searchProducts = createProductSearch();
