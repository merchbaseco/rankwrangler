import { useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { type KeywordFilters, parseKeywordFilters, writeKeywordFilters } from './keyword-filters';

export const useKeywordFilters = () => {
    const [params, setParams] = useSearchParams();
    const filters = useMemo(() => parseKeywordFilters(params), [params]);
    const update = useCallback(
        (patch: Partial<KeywordFilters>) => {
            setParams(current => writeKeywordFilters(current, patch), { replace: true });
        },
        [setParams]
    );
    return { filters, update };
};
