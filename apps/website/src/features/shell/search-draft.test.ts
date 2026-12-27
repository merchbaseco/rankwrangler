import { describe, expect, test } from 'bun:test';
import {
    hasUnpushedDraft,
    initialSearchDraft,
    isBulkInsertion,
    reduceSearchDraft,
    type SearchDraftEvent,
} from './search-draft';

const run = (events: readonly SearchDraftEvent[], url = '') =>
    events.reduce(reduceSearchDraft, initialSearchDraft(url));

describe('search draft', () => {
    test('recognizes pastes and complete insertions without flushing ordinary typing or composition', () => {
        const edit = { inputType: 'insertText', data: 'shirt', isComposing: false };
        expect(isBulkInsertion(edit, '', 'shirt')).toBe(true);
        expect(isBulkInsertion({ ...edit, data: null, inputType: 'insertFromPaste' }, '', 'a')).toBe(true);
        expect(isBulkInsertion({ ...edit, data: 's' }, '', 's')).toBe(false);
        expect(isBulkInsertion({ ...edit, data: '🐶' }, '', '🐶')).toBe(false);
        expect(isBulkInsertion({ ...edit, isComposing: true }, '', 'shirt')).toBe(false);
        expect(isBulkInsertion({ ...edit, inputType: 'deleteContentBackward' }, 'abc', 'ab')).toBe(false);
        const unknown = { ...edit, inputType: '', data: null };
        expect(isBulkInsertion(unknown, 'cat', 'dog')).toBe(true);
        expect(isBulkInsertion(unknown, 'cat', 'cart')).toBe(false);
        expect(isBulkInsertion(unknown, 'cat', 'cot')).toBe(false);
        expect(isBulkInsertion(unknown, 'shirt', '')).toBe(false);
    });

    test('fast typing keeps every keystroke while late URL updates arrive', () => {
        const state = run([
            { focused: true, type: 'focus' },
            { type: 'type', value: 'c' },
            { type: 'commit' },
            { type: 'type', value: 'ca' },
            { type: 'type', value: 'cat' },
            { type: 'url', value: 'c' },
        ]);
        expect(state.draft).toBe('cat');
        expect(hasUnpushedDraft(state)).toBe(true);
    });

    test('a stale echo of an older push never rewinds the focused input', () => {
        const state = run([
            { focused: true, type: 'focus' },
            { type: 'type', value: 'c' },
            { type: 'commit' },
            { type: 'type', value: 'ca' },
            { type: 'commit' },
            { type: 'type', value: 'cat' },
            { type: 'url', value: 'c' },
            { type: 'url', value: 'ca' },
        ]);
        expect(state.draft).toBe('cat');
    });

    test('outside navigation replaces the draft when the input is not focused', () => {
        const state = run(
            [
                { type: 'type', value: 'fish' },
                { type: 'commit' },
                { type: 'url', value: 'fish' },
                { type: 'url', value: 'nurse' },
            ],
            ''
        );
        expect(state.draft).toBe('nurse');
        expect(hasUnpushedDraft(state)).toBe(false);
    });

    test('a pushed draft is settled once the URL catches up', () => {
        const state = run([
            { type: 'type', value: 'pickle' },
            { type: 'commit' },
            { type: 'url', value: 'pickle' },
        ]);
        expect(state).toEqual({
            draft: 'pickle',
            focused: false,
            pushed: 'pickle',
            seenUrl: 'pickle',
        });
    });
});
