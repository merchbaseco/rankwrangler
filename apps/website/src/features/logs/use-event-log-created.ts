import { useEffect, useRef } from 'react';
import { api } from '@/lib/trpc';

export const useEventLogCreated = (enabled: boolean) => {
    const utils = api.useUtils();
    const listTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
    const histogramTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
    useEffect(
        () => () => {
            for (const timer of [listTimer, histogramTimer]) {
                if (timer.current) {
                    clearTimeout(timer.current);
                }
                timer.current = null;
            }
        },
        []
    );
    api.api.app.activity.created.useSubscription(undefined, {
        enabled,
        onData: () => {
            // WARNING: jobs log in bursts; never cancel a refresh already running
            const options = { cancelRefetch: false };
            if (!listTimer.current) {
                listTimer.current = setTimeout(() => {
                    listTimer.current = null;
                    utils.api.app.eventLogs
                        .invalidate(undefined, undefined, options)
                        .catch(() => undefined);
                }, listCoalesceMs);
            }
            if (!histogramTimer.current) {
                histogramTimer.current = setTimeout(() => {
                    histogramTimer.current = null;
                    utils.api.app.eventLogHistogram
                        .invalidate(undefined, undefined, options)
                        .catch(() => undefined);
                }, histogramCoalesceMs);
            }
        },
    });
};

const listCoalesceMs = 1000;
const histogramCoalesceMs = 15_000;
