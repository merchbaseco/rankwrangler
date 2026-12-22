import { Button, Tooltip } from '@heroui/react';
import { Copy01Icon } from '@hugeicons-pro/core-stroke-rounded';
import type { ReactNode } from 'react';
import { MISSING_VALUE } from '@/lib/missing-value';
import { Icon } from '@/components/ui/icon';
import { daysSince, formatPrice } from '@rankwrangler/history-chart/bsr-format';
import { KeyValue } from '@/features/shell/term-pane';
import type { ProductPageDetail } from './use-product-detail';

export const ProductListing = ({
    asin,
    priceTrend,
    product,
}: {
    asin: string;
    priceTrend: { isLoading: boolean; label: string | null };
    product: ProductPageDetail | null;
}) => {
    const published = product?.dateFirstAvailable ?? null;
    const age = daysSince(published);
    const price = formatPrice(product?.keepa?.currentNewPrice);
    const category = product?.rootCategoryDisplayName ?? null;

    return (
        <dl className="key-values">
            <Property label="ASIN">
                <span className="font-mono" data-selectable-text>
                    {asin}
                </span>
                <Tooltip>
                    <Button
                        aria-label="Copy ASIN"
                        isIconOnly
                        onPress={() => copyText(asin)}
                        size="sm"
                        variant="ghost"
                    >
                        <Icon icon={Copy01Icon} />
                    </Button>
                    <Tooltip.Content>Copy ASIN</Tooltip.Content>
                </Tooltip>
            </Property>
            <Property key={published ? 'published' : 'published-pending'} label="Published">
                {published ? (
                    <>
                        <span className="font-mono">{formatLongDate(published)}</span>
                        {age === null ? null : <Aside mono>{age}d</Aside>}
                    </>
                ) : (
                    <Missing />
                )}
            </Property>
            <Property
                // WARNING: the keys remount a row when its value lands so the right-aligned figure never slides
                key={price && !priceTrend.isLoading ? 'price' : 'price-pending'}
                label="Price"
            >
                {price && !priceTrend.isLoading ? (
                    <>
                        <span className="font-mono">{price}</span>
                        {priceTrend.label ? <Aside mono>{priceTrend.label}</Aside> : null}
                    </>
                ) : (
                    <Missing />
                )}
            </Property>
            <Property key={category ? 'category' : 'category-pending'} label="Category">
                {category ? <span className="truncate">{category}</span> : <Missing />}
            </Property>
        </dl>
    );
};

const Missing = () => <span className="text-muted">{MISSING_VALUE}</span>;

const Property = ({ children, label }: { children: ReactNode; label: string }) => (
    <KeyValue label={label}>
        <span className="flex min-w-0 items-center gap-x-1">{children}</span>
    </KeyValue>
);

const Aside = ({ children, mono = false }: { children: ReactNode; mono?: boolean }) => (
    <span className={mono ? 'shrink-0 font-mono text-muted' : 'shrink-0 text-muted'}>
        · {children}
    </span>
);

const formatLongDate = (iso: string) =>
    new Intl.DateTimeFormat('en-US', {
        day: 'numeric',
        month: 'short',
        timeZone: 'UTC',
        year: 'numeric',
    }).format(new Date(iso));

const copyText = (value: string) => {
    navigator.clipboard.writeText(value).catch((error: unknown) => {
        console.error('Copy to clipboard failed', error);
    });
};
