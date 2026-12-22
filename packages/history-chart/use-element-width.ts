import { useCallback, useEffect, useState } from 'react';

export const useElementWidth = <T extends HTMLElement>() => {
    const [element, setElement] = useState<T | null>(null);
    const [width, setWidth] = useState(0);
    useEffect(() => {
        if (!element) {
            return;
        }
        const observer = new ResizeObserver(([entry]) => {
            setWidth(Math.floor(entry?.contentRect.width ?? 0));
        });
        observer.observe(element);
        return () => observer.disconnect();
    }, [element]);
    const ref = useCallback((node: T | null) => setElement(node), []);
    return { ref, width };
};
