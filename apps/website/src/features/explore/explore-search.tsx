import { ShellSearch } from '@/features/shell/shell-search';
import { useSubmitSearchInterest } from '@/features/shell/use-submit-search-interest';

export const ExploreSearch = ({
    onChange,
    value,
}: {
    onChange: (value: string) => void;
    value: string;
}) => {
    const submit = useSubmitSearchInterest();
    return (
        <ShellSearch
            flushBulkInput
            label="Search designs"
            onChange={onChange}
            onSubmit={submit}
            placeholder="Search designs, brands, ASINs"
            value={value}
        />
    );
};
