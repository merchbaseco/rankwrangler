import { useMemo } from 'react';
import { formatPrice } from '@/features/bsr/bsr-format';
import type { PriceStep } from './price-steps';
import { priceStripGeometry } from './price-strip-geometry';

/** Price data the rank chart draws under its plot. */
export interface RankChartPrice {
    readonly currencyCode: string | null;
    readonly steps: readonly PriceStep[];
}

/**
 * The price strip under the rank chart, on its time axis: the price a buyer
 * paid as a step line, and during a sale the set price dashed above it with
 * the markdown shaded between. The window's high and low price label the rail
 * side. Says so when the window holds no price.
 */
export const RankChartPriceStrip = ({
    left,
    price,
    right,
    span,
    top,
    bottom,
}: {
    left: number;
    price: RankChartPrice;
    right: number;
    span: { start: number; end: number };
    top: number;
    bottom: number;
}) => {
    const geometry = useMemo(
        () =>
            priceStripGeometry(price.steps, {
                currencyCode: price.currencyCode,
                plot: { bottom, left, right, top },
                span,
            }),
        [price, bottom, left, right, top, span]
    );
    return (
        <g>
            <path className="rank-chart__grid" d={`M${left} ${top} H${right}`} />
            {geometry ? (
                <>
                    {geometry.sales.map(sale => (
                        <rect
                            className="rank-chart__sale"
                            height={sale.height}
                            key={sale.x}
                            width={sale.width}
                            x={sale.x}
                            y={sale.y}
                        />
                    ))}
                    <path className="rank-chart__list-price" d={geometry.list} />
                    <path className="rank-chart__price" d={geometry.line} />
                    {geometry.ticks.map(tick => (
                        <text
                            className="rank-chart__tick"
                            dominantBaseline="middle"
                            key={tick.label}
                            x={right + 8}
                            y={tick.y}
                        >
                            {tick.label}
                        </text>
                    ))}
                </>
            ) : (
                <text
                    className="rank-chart__tick"
                    dominantBaseline="middle"
                    x={left + 8}
                    y={(top + bottom) / 2}
                >
                    No price history in this range
                </text>
            )}
        </g>
    );
};

/** The tooltip's price line for one step: `$17.99 $19.99` with the set price struck on a sale. */
export const PriceTip = ({
    currencyCode,
    step,
}: {
    currencyCode: string | null;
    step: PriceStep | null;
}) => {
    if (step?.effective === null || step?.effective === undefined || step.set === null) {
        return <span className="text-muted">No offer</span>;
    }
    const paid = formatPrice({ amountMinor: step.effective, currencyCode });
    return (
        <span className="font-mono">
            {paid}
            {step.set > step.effective ? (
                <>
                    {' '}
                    <s className="text-muted">
                        {formatPrice({ amountMinor: step.set, currencyCode })}
                    </s>{' '}
                    <span className="text-accent">
                        −{Math.round((1 - step.effective / step.set) * 100)}%
                    </span>
                </>
            ) : null}
        </span>
    );
};
