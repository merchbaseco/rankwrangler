import type { RouterInputs } from '@/lib/trpc';

export type EventRange = RouterInputs['api']['app']['eventLogHistogram']['range'];

export const eventRanges: ReadonlyArray<{
    readonly bucketMs: number;
    readonly buckets: number;
    readonly id: EventRange;
    readonly label: string;
}> = [
    { bucketMs: 60_000, buckets: 60, id: '1h', label: '1h' },
    { bucketMs: 30 * 60_000, buckets: 48, id: '24h', label: '24h' },
    { bucketMs: 3 * 3_600_000, buckets: 56, id: '7d', label: '7d' },
];

// WARNING: must bucket-align like the server's histogram, or the list and histogram show different events
export const eventRangeStart = (range: EventRange, now: number) => {
    const { bucketMs, buckets } = eventRanges.find(item => item.id === range) ?? fallback;
    const end = (Math.floor(now / bucketMs) + 1) * bucketMs;
    return new Date(end - buckets * bucketMs).toISOString();
};

export const formatBucket = (iso: string, range: EventRange) =>
    (range === '7d' ? weekFormatter : clockFormatter).format(new Date(iso));

const fallback = { bucketMs: 30 * 60_000, buckets: 48 };

const clockFormatter = new Intl.DateTimeFormat('en-US', {
    hour: '2-digit',
    hour12: false,
    minute: '2-digit',
});

const weekFormatter = new Intl.DateTimeFormat('en-US', {
    hour: '2-digit',
    hour12: false,
    weekday: 'short',
});
