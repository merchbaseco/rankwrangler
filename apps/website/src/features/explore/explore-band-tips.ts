import { formatBsrCompact, formatCompact, formatCount, formatShortDate } from '@rankwrangler/history-chart/bsr-format';
import { type BsrTier, bsrTierDefinitions } from '@rankwrangler/history-chart/bsr-tier';

export const bsrBucketTip = (
    buckets: readonly {
        readonly bucketMax: number;
        readonly count: number;
        readonly tier: BsrTier;
    }[],
    index: number
) => {
    const bucket = buckets[index];
    if (!bucket) {
        return null;
    }
    const low = (buckets[index - 1]?.bucketMax ?? 0) + 1;
    const range =
        index === buckets.length - 1
            ? `#${formatCount(low)}+`
            : `#${formatCount(low)}–#${formatCount(bucket.bucketMax)}`;
    return `${range} · ${bsrTierDefinitions[bucket.tier].label} · ${designs(bucket.count)}`;
};

export const publishedDayTip = (
    days: readonly { readonly day: string; readonly count: number }[],
    index: number
) => {
    const day = days[index];
    return day
        ? `${formatShortDate(`${day.day}T00:00:00Z`)} · ${formatCount(day.count)} published`
        : null;
};

export const improvingTip = (share: number | null) =>
    share === null
        ? 'Not enough history to compare a week back'
        : `${Math.round(share * 100)}% of results ranked better than 7 days ago`;

export const soldBucketTip = (
    buckets: readonly {
        readonly count: number;
        readonly max: number | null;
        readonly min: number;
    }[],
    index: number
) => {
    const bucket = buckets[index];
    if (!bucket) {
        return null;
    }
    const range =
        bucket.max === null
            ? `${formatCount(bucket.min)}+`
            : bucket.min === 0
              ? `under ${formatCount(bucket.max)}`
              : `${formatCount(bucket.min)}–${formatCount(bucket.max - 1)}`;
    return `${designs(bucket.count)} · ${range}/mo`;
};

export const bsrAxis = (buckets: readonly { readonly bucketMax: number }[]) => {
    const low = buckets.at(-2)?.bucketMax;
    return low === undefined ? null : (['#1', `${formatBsrCompact(low + 1)}+`] as const);
};

export const soldAxis = (
    buckets: readonly { readonly max: number | null; readonly min: number }[]
) => {
    const first = buckets[0];
    const last = buckets.at(-1);
    return first?.max && last
        ? ([`<${formatCompact(first.max)}/mo`, `${formatCompact(last.min)}+/mo`] as const)
        : null;
};

export const publishedAxis = (days: readonly { readonly day: string }[]) => {
    const first = days[0];
    return first ? ([formatShortDate(`${first.day}T00:00:00Z`), 'Today'] as const) : null;
};

const designs = (count: number) => `${formatCount(count)} ${count === 1 ? 'design' : 'designs'}`;
