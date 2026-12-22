import { type KeyboardEvent, type MouseEvent, type SyntheticEvent, useState } from 'react';

export const useRowMenuTarget = <T>(
    rowIdAttribute: string,
    resolve: (id: string) => T | undefined
) => {
    const [target, setTarget] = useState<T | null>(null);

    const pick = (event: SyntheticEvent) => {
        const id = findRowId(event.target, rowIdAttribute);
        const row = id ? resolve(id) : undefined;
        if (row === undefined) {
            event.stopPropagation();
            return;
        }
        setTarget(row);
    };

    const triggerProps = {
        onContextMenuCapture: (event: MouseEvent<HTMLDivElement>) => pick(event),
        onKeyDownCapture: (event: KeyboardEvent<HTMLDivElement>) => {
            // WARNING: macOS Control+Enter fires no contextmenu in some browsers; React Aria opens the menu on keydown.
            if (event.ctrlKey && event.key === 'Enter') {
                pick(event);
            }
        },
    };

    return { target, triggerProps };
};

const findRowId = (target: EventTarget, attribute: string) => {
    if (!(target instanceof Element)) {
        return null;
    }
    // WARNING: match [role="row"], not tr: a virtualized DataGrid renders rows as divs.
    const row = target.closest('[role="row"]');
    return row?.querySelector(`[${attribute}]`)?.getAttribute(attribute) ?? null;
};
