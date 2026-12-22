import { type MouseEvent, type PointerEvent, type ReactNode, useEffect, useRef } from 'react';

export const GridRowLinks = ({
    children,
    hrefOf,
    onRowIntent,
}: {
    children: ReactNode;
    hrefOf: (key: string) => string | undefined;
    onRowIntent?: (key: string) => void;
}) => {
    const intent = useRef<{ key: string; timer: number } | null>(null);
    useEffect(() => () => clearIntent(intent.current), []);

    const rowHref = (event: MouseEvent | PointerEvent) => {
        const key = rowKey(event);
        return key ? hrefOf(key) : undefined;
    };

    const handlePointerOver = (event: PointerEvent) => {
        const key = rowKey(event);
        if (!onRowIntent || key === intent.current?.key) {
            return;
        }
        clearIntent(intent.current);
        intent.current = key
            ? { key, timer: window.setTimeout(() => onRowIntent(key), ROW_INTENT_MS) }
            : null;
    };

    // WARNING: stop the press reaching the row, or it opens the row here and moves the selection.
    const handlePointerDown = (event: PointerEvent) => {
        if (opensElsewhere(event) && rowHref(event)) {
            event.stopPropagation();
        }
    };
    const handleClick = (event: MouseEvent) => {
        const href = opensElsewhere(event) ? rowHref(event) : undefined;
        if (href) {
            event.preventDefault();
            event.stopPropagation();
            openLink(href, event);
        }
    };

    return (
        <div
            className="contents"
            onAuxClick={handleClick}
            onClickCapture={handleClick}
            onPointerDownCapture={handlePointerDown}
            onPointerOver={onRowIntent ? handlePointerOver : undefined}
        >
            {children}
        </div>
    );
};

const ROW_INTENT_MS = 80;

const rowKey = (event: MouseEvent | PointerEvent) => {
    if (!(event.target instanceof Element) || event.target.closest('a[href]')) {
        return undefined;
    }
    return event.target.closest('.table__body [role="row"]')?.getAttribute('data-key') ?? undefined;
};

const clearIntent = (intent: { timer: number } | null) => {
    if (intent) {
        window.clearTimeout(intent.timer);
    }
};

const opensElsewhere = (event: MouseEvent | PointerEvent) =>
    event.button === 1 ||
    (event.button === 0 && (event.metaKey || event.ctrlKey || event.shiftKey));

const openLink = (href: string, event: MouseEvent) => {
    const isMiddle = event.button === 1;
    const isMac = /Mac|iPhone|iPad/.test(navigator.userAgent);
    const link = document.createElement('a');
    link.href = href;
    link.hidden = true;
    document.body.append(link);
    link.dispatchEvent(
        new window.MouseEvent('click', {
            altKey: event.altKey,
            cancelable: true,
            ctrlKey: event.ctrlKey || (isMiddle && !isMac),
            metaKey: event.metaKey || (isMiddle && isMac),
            shiftKey: event.shiftKey,
        })
    );
    link.remove();
};
