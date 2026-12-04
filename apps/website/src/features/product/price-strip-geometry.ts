import { formatPrice } from '@/features/bsr/bsr-format';
import type { PriceStep } from './price-steps';

export interface PriceStripGeometry {
    /** What a buyer paid, as steps; broken where there was no offer. */
    readonly line: string;
    /** The set price over each sale, dashed above the line. */
    readonly list: string;
    /** The gap between set and paid price during each sale. */
    readonly sales: readonly {
        readonly x: number;
        readonly y: number;
        readonly width: number;
        readonly height: number;
    }[];
    /** The window's highest and lowest price, labelled at their heights. */
    readonly ticks: readonly { readonly y: number; readonly label: string }[];
}

/**
 * Lays price steps into a strip under the rank chart, on the rank chart's own
 * time span so the two read against each other. The price axis is linear over
 * the window's own range, padded so a flat price still reads as a line.
 * Returns null when the window holds no price.
 */
export const priceStripGeometry = (
    steps: readonly PriceStep[],
    {
        currencyCode,
        plot,
        span,
    }: {
        currencyCode: string | null;
        plot: { left: number; right: number; top: number; bottom: number };
        span: { start: number; end: number };
    }
): PriceStripGeometry | null => {
    if (!(span.end > span.start)) {
        return null;
    }
    const x = (time: number) =>
        plot.left + ((time - span.start) / (span.end - span.start)) * (plot.right - plot.left);
    const segments = steps.flatMap((step, index) => {
        const from = Math.max(step.start, span.start);
        const to = Math.min(steps[index + 1]?.start ?? span.end, span.end);
        return to > from ? [{ ...step, x0: x(from), x1: x(to) }] : [];
    });
    const prices = segments.flatMap(segment =>
        segment.effective === null || segment.set === null ? [] : [segment.effective, segment.set]
    );
    if (prices.length === 0) {
        return null;
    }
    const low = Math.min(...prices);
    const high = Math.max(...prices);
    const pad = high > low ? (high - low) * PAD : high * PAD;
    const y = (cents: number) =>
        plot.bottom - ((cents - (low - pad)) / (high - low + 2 * pad)) * (plot.bottom - plot.top);

    let line = '';
    let penDown = false;
    for (const segment of segments) {
        if (segment.effective === null) {
            penDown = false;
            continue;
        }
        const level = fixed(y(segment.effective));
        line += penDown
            ? ` V${level} H${fixed(segment.x1)}`
            : `M${fixed(segment.x0)} ${level} H${fixed(segment.x1)}`;
        penDown = true;
    }
    const onSale = segments.flatMap(segment =>
        segment.effective !== null && segment.set !== null && segment.set > segment.effective
            ? [{ ...segment, effective: segment.effective, set: segment.set }]
            : []
    );
    return {
        line,
        list: onSale
            .map(sale => `M${fixed(sale.x0)} ${fixed(y(sale.set))} H${fixed(sale.x1)}`)
            .join(' '),
        sales: onSale.map(sale => ({
            height: y(sale.effective) - y(sale.set),
            width: sale.x1 - sale.x0,
            x: sale.x0,
            y: y(sale.set),
        })),
        ticks: [...new Set([high, low])].map(cents => ({
            label: formatPrice({ amountMinor: cents, currencyCode }) ?? String(cents / 100),
            y: y(cents),
        })),
    };
};

/** Headroom around the window's price range, as a share of it. */
const PAD = 0.25;

const fixed = (value: number) => value.toFixed(1);
