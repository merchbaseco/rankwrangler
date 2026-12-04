import { formatPrice } from '@/features/bsr/bsr-format';
import type { PriceStep } from './price-steps';

export interface PriceAxisGeometry {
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
    /** The price axis's labelled steps, for the right edge of the plot. */
    readonly ticks: readonly { readonly y: number; readonly label: string }[];
}

/**
 * Lays price steps over the rank chart's plot on a second, linear y axis and
 * the rank chart's own time span, so price and rank read against each other.
 * The axis runs over the window's own prices in whole 1-2-5 dollar steps with
 * a step of air above and below, so a flat price still sits mid-plot.
 * Returns null when the window holds no price.
 */
export const priceAxisGeometry = (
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
): PriceAxisGeometry | null => {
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
    const step = Math.max(MIN_STEP_CENTS, niceStep((high - low) / TICK_TARGET));
    const floor = Math.max(0, (Math.floor(low / step) - 1) * step);
    const ceiling = (Math.ceil(high / step) + 1) * step;
    const y = (cents: number) =>
        plot.bottom - ((cents - floor) / (ceiling - floor)) * (plot.bottom - plot.top);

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
        ticks: Array.from({ length: Math.round((ceiling - floor) / step) + 1 }, (_, index) => {
            const cents = floor + index * step;
            return { label: priceLabel(cents, currencyCode), y: y(cents) };
        }),
    };
};

/** About this many steps across the window's own price range. */
const TICK_TARGET = 3;
/** The axis never steps finer than a dollar. */
const MIN_STEP_CENTS = 100;

/** The 1-2-5 step at or above `raw`. */
const niceStep = (raw: number) => {
    const power = 10 ** Math.floor(Math.log10(Math.max(raw, 1)));
    const mantissa = raw / power;
    return (mantissa <= 1 ? 1 : mantissa <= 2 ? 2 : mantissa <= 5 ? 5 : 10) * power;
};

/** `$18`, or `$17.50` off a whole dollar. */
const priceLabel = (cents: number, currencyCode: string | null) => {
    const label = formatPrice({ amountMinor: cents, currencyCode }) ?? String(cents / 100);
    return cents % 100 === 0 ? label.replace(wholeCents, '') : label;
};

const wholeCents = /[.,]00(?=\D*$)/;

const fixed = (value: number) => value.toFixed(1);
