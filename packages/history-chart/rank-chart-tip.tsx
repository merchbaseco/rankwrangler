import { formatBsr, formatPrice } from './bsr-format';
import { bsrTierDefinitions, classifyBsr, tierClassName } from './bsr-tier';
import { type PriceStep, priceAt } from './price-steps';
import type { RankChartPrice } from './rank-chart-price';
import type { RankPoint } from './sparkline-geometry';

/**
 * One sample's readout for the rank chart's tooltip: the rank in its tier's
 * ink, the price then (when the chart shows price), and `Tier · date`. Styled
 * by `rank-chart.css`, so any host's tooltip surface can carry it.
 */
export const RankChartTip = ({
    point,
    price,
}: {
    point: RankPoint;
    price: RankChartPrice | null;
}) => {
    const tier = classifyBsr(point.salesRank);
    return (
        <span className={`rank-chart-tip ${tierClassName(tier)}`}>
            <span className="rank-chart-tip__rank">{formatBsr(point.salesRank)}</span>
            {price ? (
                <PriceTip
                    currencyCode={price.currencyCode}
                    step={priceAt(price.steps, Date.parse(point.at))}
                />
            ) : null}
            <span className="rank-chart-tip__muted">
                {bsrTierDefinitions[tier].label} · {formatSampleDate(point.at)}
            </span>
        </span>
    );
};

/** The tooltip's price line for one step: `$17.99 $19.99` with the set price struck on a sale. */
const PriceTip = ({
    currencyCode,
    step,
}: {
    currencyCode: string | null;
    step: PriceStep | null;
}) => {
    if (step?.effective === null || step?.effective === undefined || step.set === null) {
        return <span className="rank-chart-tip__muted">No offer</span>;
    }
    const paid = formatPrice({ amountMinor: step.effective, currencyCode });
    return (
        <span className="rank-chart-tip__price">
            {paid}
            {step.set > step.effective ? (
                <>
                    {' '}
                    <s className="rank-chart-tip__muted">
                        {formatPrice({ amountMinor: step.set, currencyCode })}
                    </s>{' '}
                    <span className="rank-chart-tip__sale">
                        −{Math.round((1 - step.effective / step.set) * 100)}%
                    </span>
                </>
            ) : null}
        </span>
    );
};

const formatSampleDate = (iso: string) =>
    new Intl.DateTimeFormat('en-US', {
        day: 'numeric',
        month: 'short',
        timeZone: 'UTC',
        year: 'numeric',
    }).format(new Date(iso));
