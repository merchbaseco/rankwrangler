import { useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { ShellSearch } from '@/features/shell/shell-search';
import { useSubmitSearchInterest } from '@/features/shell/use-submit-search-interest';

export const ProductSearch = () => {
    const navigate = useNavigate();
    const submit = useSubmitSearchInterest();
    const openResults = useCallback(
        (value: string) => {
            const q = value.trim();
            submit(q);
            navigate(q ? `/explore?${new URLSearchParams({ q })}` : '/explore');
        },
        [navigate, submit]
    );
    return (
        <ShellSearch
            label="Search designs"
            onChange={ignoreDraft}
            onSubmit={openResults}
            placeholder="Search designs, brands, ASINs"
            value=""
        />
    );
};

const ignoreDraft = () => {};
