import { AsyncLocalStorage } from 'node:async_hooks';

type Span = { name: string; ms: number };
const spans = new AsyncLocalStorage<Span[]>();

export const collectRequestTiming = <T>(collected: Span[], work: () => T) =>
    spans.run(collected, work);

export const measure = async <T>(name: string, work: () => Promise<T>): Promise<T> => {
    const collected = spans.getStore();
    const started = performance.now();
    try {
        return await work();
    } finally {
        collected?.push({ name, ms: performance.now() - started });
    }
};
