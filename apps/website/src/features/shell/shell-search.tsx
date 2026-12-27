import { Kbd, SearchField } from '@heroui/react';
import { PageToolbar } from './page-toolbar';
import { isBulkInsertion } from './search-draft';
import { useSearchDraft } from './use-search-draft';
import { useSearchFocusShortcut } from './use-search-focus-shortcut';

export const ShellSearch = ({
    flushBulkInput = false,
    label,
    onChange,
    onSubmit,
    placeholder,
    value,
}: {
    flushBulkInput?: boolean;
    label: string;
    placeholder: string;
    onChange: (value: string) => void;
    onSubmit?: (value: string) => void;
    value: string;
}) => {
    const search = useSearchDraft(value, onChange);
    useSearchFocusShortcut(inputSelector);
    return (
        <PageToolbar>
            <SearchField
                aria-label={label}
                className="banner-search"
                fullWidth
                variant="secondary"
                onChange={search.onChange}
                onFocusChange={search.onFocusChange}
                onSubmit={submitted => {
                    search.flush(submitted);
                    onSubmit?.(submitted);
                }}
                value={search.draft}
            >
                <SearchField.Group>
                    <SearchField.SearchIcon />
                    <SearchField.Input
                        className="min-w-0"
                        placeholder={placeholder}
                        onInput={event => {
                            if (
                                flushBulkInput &&
                                event.nativeEvent instanceof InputEvent &&
                                isBulkInsertion(event.nativeEvent, search.draft, event.currentTarget.value)
                            ) {
                                search.flush(event.currentTarget.value);
                            }
                        }}
                    />
                    <span aria-hidden className="banner-search__keys">
                        <Kbd>
                            <Kbd.Abbr keyValue="command" />
                        </Kbd>
                        <Kbd>
                            <Kbd.Content>K</Kbd.Content>
                        </Kbd>
                    </span>
                </SearchField.Group>
            </SearchField>
        </PageToolbar>
    );
};

const inputSelector = '.banner-search input';
