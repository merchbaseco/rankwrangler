import { type PointerEvent, useId, useMemo, useState } from 'react';
import { CursorTooltip } from '@/components/ui/cursor-tooltip';
import { formatBsr } from '@/features/bsr/bsr-format';
import { bsrTierDefinitions, classifyBsr, tierClassName } from '@/features/bsr/bsr-tier';
import { nearestSampleIndex, type RankPoint } from '@/features/bsr/sparkline-geometry';
import { useElementWidth } from '@/hooks/use-element-width';
import { cn } from '@/lib/utils';
import { priceAt } from './price-steps';
import { PriceTip, type RankChartPrice, RankChartPriceLayer } from './rank-chart-price';
import type { RankScale } from './rank-history-axis';
import { rankChartGeometry } from './rank-history-geometry';

/** Room right of the plot for the price axis's labels (`$22`, `$17.50`), before the tier rail. */
const PRICE_AXIS_WIDTH = 48;

/**
 * BSR over time with the best rank at the floor (fixed tier bands or fit), in the Grid
 * direction's halftone: the exact line over a dotted fill whose dots take the
 * ink of the tier the rank was in at that moment, so color says where the
 * rank was and never paints a tier it did not reach. A thin rail and name at
 * the right edge mark each band, dashed rules its thresholds. The best sample is ringed, the latest dotted in its tier; the
 * pointer reads the nearest sample in a cursor tooltip. With `price`, the price
 * draws over the plot on its own right-hand axis and the tooltip adds the price then.
 * It measures its width and draws at that pixel size so the dots stay round.
 */
export const RankHistoryChart = ({
    height,
    price,
    scale,
    series,
}: {
    /** Drawing height in px. */
    height: number;
    /** Price to draw over the rank, or null for none. */
    price: RankChartPrice | null;
    scale: RankScale;
    series: readonly RankPoint[];
}) => {
    const rightAxis = price ? PRICE_AXIS_WIDTH : 0;
    const { ref, width } = useElementWidth<HTMLDivElement>();
    const geometry = useMemo(
        () => (width > 0 ? rankChartGeometry(series, { height, rightAxis, scale, width }) : null),
        [series, height, rightAxis, scale, width]
    );
    const [hovered, setHovered] = useState<number | null>(null);
    // A fragment-safe id prefix: React's ids carry punctuation `url(#…)` would need escaping.
    const id = `rank${useId().replace(nonWord, '')}`;
    const ranked = useMemo(() => series.filter(point => point.salesRank > 0), [series]);
    const latest = ranked.at(-1);
    const shown = ranked[hovered ?? ranked.length - 1];

    const handlePointerMove = (event: PointerEvent<SVGSVGElement>) => {
        if (!geometry) {
            return;
        }
        const bounds = event.currentTarget.getBoundingClientRect();
        setHovered(
            nearestSampleIndex(
                geometry.points.map(point => point.x),
                event.clientX - bounds.left
            )
        );
    };

    const runTiers = [...new Set(geometry?.runs.map(run => run.tier))];
    const cursor = hovered === null ? null : geometry?.points[hovered];
    const best = geometry?.points[geometry.best];
    const end = geometry?.points.at(-1);
    return (
        <div className="rank-chart" ref={ref}>
            {geometry ? (
                <CursorTooltip
                    content={shown ? <SampleTip point={shown} price={price} /> : null}
                    triggerClassName="block"
                >
                    <svg
                        aria-label={
                            latest ? `BSR history, latest ${formatBsr(latest.salesRank)}` : 'BSR history'
                        }
                        height={height}
                        onPointerLeave={() => setHovered(null)}
                        onPointerMove={handlePointerMove}
                        role="img"
                        viewBox={`0 0 ${width} ${height}`}
                        width={width}
                    >
                        <defs>
                            {runTiers.map(tier => (
                                <pattern
                                    className={tierClassName(tier)}
                                    height={3}
                                    id={`${id}-dots-${tier}`}
                                    key={tier}
                                    patternUnits="userSpaceOnUse"
                                    width={3}
                                >
                                    <circle className="halftone-spark__dot" cx={1.5} cy={1.5} />
                                </pattern>
                            ))}
                            {runTiers.map(tier => (
                                <clipPath id={`${id}-runs-${tier}`} key={tier}>
                                    {geometry.runs
                                        .filter(run => run.tier === tier)
                                        .map(run => (
                                            <rect
                                                height={geometry.plot.bottom - geometry.plot.top}
                                                key={run.x0}
                                                width={Math.max(0, run.x1 - run.x0)}
                                                x={run.x0}
                                                y={geometry.plot.top}
                                            />
                                        ))}
                                </clipPath>
                            ))}
                        </defs>
                        <path className="rank-chart__grid" d={geometry.grid} />
                        {runTiers.map(tier => (
                            <path
                                className="rank-chart__fill"
                                clipPath={`url(#${id}-runs-${tier})`}
                                d={geometry.area}
                                fill={`url(#${id}-dots-${tier})`}
                                key={tier}
                            />
                        ))}
                        <path className="rank-chart__cut" d={geometry.cuts} />
                        {geometry.bands.map(band => (
                            <g className={tierClassName(band.tier)} key={band.tier}>
                                <rect
                                    className="rank-chart__rail"
                                    height={Math.max(0, band.height - 2)}
                                    width={3}
                                    x={geometry.plot.right + rightAxis + 8}
                                    y={band.y + 1}
                                />
                                {band.label ? (
                                    <text
                                        className="rank-chart__band-label"
                                        dominantBaseline="middle"
                                        x={geometry.plot.right + rightAxis + 17}
                                        y={band.y + band.height / 2}
                                    >
                                        {bsrTierDefinitions[band.tier].label}
                                    </text>
                                ) : null}
                            </g>
                        ))}
                        {geometry.yTicks.map(tick => (
                            <text
                                className="rank-chart__tick"
                                dominantBaseline="middle"
                                key={tick.label}
                                textAnchor="end"
                                x={geometry.plot.left - 8}
                                y={tick.y}
                            >
                                {tick.label}
                            </text>
                        ))}
                        {geometry.xTicks.map(tick => (
                            <text
                                className="rank-chart__tick"
                                key={tick.x}
                                textAnchor="middle"
                                x={tick.x}
                                y={height - 8}
                            >
                                {tick.label}
                            </text>
                        ))}
                        <path className="rank-chart__line" d={geometry.line} />
                        {price ? (
                            <RankChartPriceLayer
                                plot={geometry.plot}
                                price={price}
                                span={geometry.span}
                            />
                        ) : null}
                        {cursor ? (
                            <line
                                className="rank-chart__cursor"
                                x1={cursor.x}
                                x2={cursor.x}
                                y1={geometry.plot.top}
                                y2={geometry.plot.bottom}
                            />
                        ) : null}
                        {best ? (
                            <circle className="rank-chart__best" cx={best.x} cy={best.y} r={3.5} />
                        ) : null}
                        {end ? (
                            <circle
                                className={cn(
                                    'rank-chart__now',
                                    tierClassName(classifyBsr(latest?.salesRank))
                                )}
                                cx={end.x}
                                cy={end.y}
                                r={4}
                            />
                        ) : null}
                        {cursor ? (
                            <circle className="rank-chart__hover" cx={cursor.x} cy={cursor.y} r={3} />
                        ) : null}
                    </svg>
                </CursorTooltip>
            ) : null}
        </div>
    );
};

const SampleTip = ({ point, price }: { point: RankPoint; price: RankChartPrice | null }) => {
    const tier = classifyBsr(point.salesRank);
    return (
        <span className={cn('flex flex-col', tierClassName(tier))}>
            <span className="font-mono font-semibold text-tier-fg">
                {formatBsr(point.salesRank)}
            </span>
            {price ? (
                <PriceTip
                    currencyCode={price.currencyCode}
                    step={priceAt(price.steps, Date.parse(point.at))}
                />
            ) : null}
            <span className="text-muted">
                {bsrTierDefinitions[tier].label} · {formatSampleDate(point.at)}
            </span>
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

const nonWord = /\W/g;
