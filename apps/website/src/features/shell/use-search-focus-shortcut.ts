import { useEffect } from 'react';
import { hasCommandModifier, isTypingTarget } from './is-typing-target';

export const useSearchFocusShortcut = (selector: string) => {
    useEffect(() => {
        const handleKeyDown = (event: KeyboardEvent) => {
            if (
                event.key === 'Escape' &&
                event.target instanceof HTMLInputElement &&
                event.target.matches(selector)
            ) {
                event.preventDefault();
                event.stopPropagation();
                event.target.blur();
                focusTable();
                return;
            }
            const isCommandK = (event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k';
            const isSlash =
                event.key === '/' && !hasCommandModifier(event) && !isTypingTarget(event.target);
            if (!(isCommandK || isSlash)) {
                return;
            }
            const input = document.querySelector<HTMLInputElement>(selector);
            if (!input) {
                return;
            }
            event.preventDefault();
            input.focus();
            input.select();
        };
        // WARNING: capture Escape ahead of the search field, whose own Escape would clear it
        window.addEventListener('keydown', handleKeyDown, true);
        return () => window.removeEventListener('keydown', handleKeyDown, true);
    }, [selector]);
};

const focusTable = () => {
    const row =
        document.querySelector<HTMLElement>('[role="grid"] [role="row"][aria-selected="true"]') ??
        document.querySelector<HTMLElement>('[role="grid"]');
    row?.focus({ preventScroll: true });
};
