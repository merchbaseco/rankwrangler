export const createSwrCache = <T>({
    freshMs,
    staleMs,
    maxEntries,
    runRefresh = work => work(),
}: {
    freshMs: number;
    staleMs: number;
    maxEntries: number;
    runRefresh?: (work: () => Promise<T>) => Promise<T>;
}) => {
    type Entry = { expiresAt: number; refreshAt: number; value: Promise<T>; refresh?: Promise<T> };
    const entries = new Map<string, Entry>();
    const store = (key: string, value: Promise<T>, now: number, previous?: Entry) => {
        const refreshAt = now + freshMs;
        const fresh = { expiresAt: refreshAt + staleMs, refreshAt, value };
        const entry = previous ? { ...previous, refresh: value } : fresh;
        entries.delete(key);
        entries.set(key, entry);
        value.then(
            () => {
                if (entries.get(key) === entry) entries.set(key, fresh);
            },
            () => {
                if (entries.get(key) !== entry) return;
                if (previous) entries.set(key, { ...previous, refreshAt });
                else entries.delete(key);
            }
        );
        while (entries.size > maxEntries) {
            const oldest = entries.keys().next().value;
            if (oldest === undefined) break;
            entries.delete(oldest);
        }
        return entry.value;
    };
    return (key: string, load: () => Promise<T>, now = Date.now()): Promise<T> => {
        const cached = entries.get(key);
        if (!cached || now >= cached.expiresAt) {
            return cached?.refresh ?? store(key, load(), now);
        }
        if (now < cached.refreshAt || cached.refresh) return cached.value;
        return store(key, runRefresh(load), now, cached);
    };
};
