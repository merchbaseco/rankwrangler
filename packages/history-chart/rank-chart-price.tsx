import { useMemo } from 'react';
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
