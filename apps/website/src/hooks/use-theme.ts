import { useCallback, useEffect, useSyncExternalStore } from 'react';
import {
    applyTheme,
    type ResolvedTheme,
    readThemePreference,
    resolveTheme,
    subscribeToSystemTheme,
    type ThemePreference,
    writeThemePreference,
} from '@/lib/theme';

export const useTheme = () => {
    const theme = useSyncExternalStore(subscribe, readThemePreference, serverPreference);
    const resolvedTheme: ResolvedTheme = useSyncExternalStore(
        subscribe,
        () => resolveTheme(readThemePreference()),
        serverTheme
    );

    useEffect(() => {
        applyTheme(theme);
        if (theme !== 'system') {
            return;
        }
        return subscribeToSystemTheme(() => applyTheme('system'));
    }, [theme]);

    const setTheme = useCallback((next: ThemePreference) => {
        writeThemePreference(next);
        applyTheme(next);
        notify();
    }, []);

    return { resolvedTheme, setTheme, theme };
};

const serverPreference = (): ThemePreference => 'system';
const serverTheme = (): ResolvedTheme => 'light';

let listeners: ReadonlyArray<() => void> = [];

const subscribe = (listener: () => void) => {
    listeners = [...listeners, listener];
    const unsubscribeSystem = subscribeToSystemTheme(listener);
    return () => {
        listeners = listeners.filter(current => current !== listener);
        unsubscribeSystem();
    };
};

const notify = () => {
    for (const listener of listeners) {
        listener();
    }
};
