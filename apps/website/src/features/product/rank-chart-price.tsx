import { useMemo } from 'react';
import { formatPrice } from '@/features/bsr/bsr-format';
import { priceAxisGeometry } from './price-axis-geometry';
import type { PriceStep } from './price-steps';

/** Price data the rank chart draws over its plot. */
export interface RankChartPrice {
    readonly currencyCode: string | null;
    readonly steps: readonly PriceStep[];
}

/**
 * Price over the rank plot on its own right-hand axis: the price a buyer paid
 * as a step line, and during a sale the set price dashed above it with the
 * markdown shaded between. The axis labels sit just right of the plot, before
 * the tier rail, in the price's ink. Draws nothing when the window holds no price.
 */
export const RankChartPriceLayer = ({
    plot,
    price,
    span,
}: {
    plot: { left: number; right: number; top: number; bottom: number };
    price: RankChartPrice;
    span: { start: number; end: number };
}) => {
    const geometry = useMemo(
        () => priceAxisGeometry(price.steps, { currencyCode: price.currencyCode, plot, span }),
        [price, plot, span]
    );
    if (!geometry) {
        return null;
    }
    return (
        <g>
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
                    className="rank-chart__price-tick"
                    dominantBaseline="middle"
                    key={tick.label}
                    x={plot.right + 8}
                    y={tick.y}
                >
                    {tick.label}
                </text>
            ))}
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
