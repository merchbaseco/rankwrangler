export const isTypingTarget = (target: EventTarget | null) => {
    if (!(target instanceof HTMLElement)) {
        return false;
    }
    if (target.isContentEditable) {
        return true;
    }
    if (target.closest('[role="menu"], [role="listbox"], [role="dialog"]')) {
        return true;
    }
    const tag = target.tagName;
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
};

export const hasCommandModifier = (event: KeyboardEvent) =>
    event.metaKey || event.ctrlKey || event.altKey;
