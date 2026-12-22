export interface SearchDraft {
    readonly draft: string;
    readonly pushed: string;
    readonly seenUrl: string;
    readonly focused: boolean;
}

export type SearchDraftEvent =
    | { readonly type: 'type'; readonly value: string }
    | { readonly type: 'commit' }
    | { readonly type: 'url'; readonly value: string }
    | { readonly type: 'focus'; readonly focused: boolean };

export const initialSearchDraft = (url: string): SearchDraft => ({
    draft: url,
    focused: false,
    pushed: url,
    seenUrl: url,
});

export const reduceSearchDraft = (state: SearchDraft, event: SearchDraftEvent): SearchDraft => {
    switch (event.type) {
        case 'type':
            return { ...state, draft: event.value };
        case 'commit':
            return { ...state, pushed: state.draft };
        case 'focus':
            return { ...state, focused: event.focused };
        case 'url': {
            if (event.value === state.seenUrl) {
                return state;
            }
            const external = event.value !== state.pushed && !state.focused;
            return external
                ? { ...state, draft: event.value, pushed: event.value, seenUrl: event.value }
                : { ...state, seenUrl: event.value };
        }
        default:
            return assertNever(event);
    }
};

export const hasUnpushedDraft = (state: SearchDraft) => state.draft !== state.pushed;

const assertNever = (value: never): never => {
    throw new Error(`Unhandled search draft event: ${JSON.stringify(value)}`);
};
