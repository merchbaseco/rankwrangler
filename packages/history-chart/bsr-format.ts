const trailingZero = /\.0$/;

const integerFormat = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });

export const formatBsr = (salesRank: number | null | undefined): string =>
    salesRank === null || salesRank === undefined ? '—' : `#${integerFormat.format(salesRank)}`;

export const formatBsrCompact = (salesRank: number | null | undefined): string =>
    salesRank === null || salesRank === undefined ? '—' : `#${formatCompact(salesRank)}`;

export const formatCount = (value: number | null | undefined): string =>
    value === null || value === undefined ? '—' : integerFormat.format(value);

export const formatCompact = (value: number): string => {
    if (value >= 1_000_000) {
        return `${trimFraction(value / 1_000_000)}M`;
    }
    if (value >= 1000) {
        return `${trimFraction(value / 1000)}K`;
    }
    return integerFormat.format(value);
};

export const formatPrice = (
    price: { amountMinor: number; currencyCode: string | null } | null | undefined
): string | null => {
    if (!price?.currencyCode) {
        return null;
    }
    return new Intl.NumberFormat('en-US', {
        currency: price.currencyCode,
        style: 'currency',
    }).format(price.amountMinor / 100);
};

export const daysSince = (iso: string | null | undefined, now = Date.now()): number | null => {
    if (!iso) {
        return null;
    }
    const time = Date.parse(iso);
    if (Number.isNaN(time) || time > now) {
        return null;
    }
    return Math.floor((now - time) / 86_400_000);
};

export const formatShortDate = (iso: string): string =>
    new Intl.DateTimeFormat('en-US', { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(
        new Date(iso)
    );

export const evenDateLabels = (
    series: readonly { readonly at: string }[],
    count: number
): string[] => {
    const start = Date.parse(series[0]?.at ?? '');
    const end = Date.parse(series.at(-1)?.at ?? '');
    if (series.length < 2 || !(end > start) || count < 2) {
        return [];
    }
    return Array.from({ length: count }, (_, index) =>
        formatShortDate(new Date(start + ((end - start) * index) / (count - 1)).toISOString())
    );
};

const trimFraction = (value: number) =>
    value >= 100 ? Math.round(value).toString() : value.toFixed(1).replace(trailingZero, '');
