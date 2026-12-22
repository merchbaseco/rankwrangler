import {
    type PointerEvent,
    type ReactElement,
    type ReactNode,
    useId,
    useMemo,
    useState,
} from 'react';
import { formatBsr } from './bsr-format';
import { bsrTierDefinitions, classifyBsr, tierClassName } from './bsr-tier';
import { type RankChartPrice, RankChartPriceLayer } from './rank-chart-price';
import { RankChartTip } from './rank-chart-tip';
import type { RankScale } from './rank-history-axis';
import { RANK_CHART_INSET, type RankChartInset, rankChartGeometry } from './rank-history-geometry';
import { nearestSampleIndex, type RankPoint } from './sparkline-geometry';
import { useElementWidth } from './use-element-width';

export interface RankChartTooltipProps {
    readonly children: ReactElement;
    readonly content: ReactNode;
    readonly anchor: { readonly x: number; readonly y: number } | null;
    readonly width: number;
}

export type RankChartTooltip = (props: RankChartTooltipProps) => ReactNode;

const PRICE_AXIS_WIDTH = 48;

export type RankChartFill = 'halftone' | 'wash';

const COMPACT_INSET: RankChartInset = { bottom: 22, left: 38, right: 14, top: 8 };

const TIME_TICK_PX = 48;

export const RankHistoryChart = ({
    compact = false,
    fill = 'halftone',
    height,
    price,
    scale,
    series,
    tooltip,
}: {
    compact?: boolean;
    fill?: RankChartFill;
    height: number;
    price: RankChartPrice | null;
    scale: RankScale;
    series: readonly RankPoint[];
    tooltip: RankChartTooltip;
}) => {
    const rightAxis = price ? PRICE_AXIS_WIDTH : 0;
    const inset = compact ? COMPACT_INSET : RANK_CHART_INSET;
    const { ref, width } = useElementWidth<HTMLDivElement>();
    const geometry = useMemo(() => {
        if (width <= 0) {
            return null;
        }
        const plotWidth = width - inset.left - inset.right - rightAxis;
        return rankChartGeometry(series, {
            height,
            inset,
            maxTimeTicks: Math.min(13, Math.max(2, Math.floor(plotWidth / TIME_TICK_PX))),
            rightAxis,
            scale,
            width,
        });
    }, [series, height, inset, rightAxis, scale, width]);
    const [hovered, setHovered] = useState<number | null>(null);
    // WARNING: React useId has punctuation that url(#...) would need escaped; keep it stripped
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

    const cursor = hovered === null ? null : geometry?.points[hovered];
    const best = geometry?.points[geometry.best];
    const end = geometry?.points.at(-1);
    const drawing = geometry ? (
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
                {geometry.bands.map(band => (
                    <pattern
                        className={tierClassName(band.tier)}
                        height={3}
                        id={`${id}-dots-${band.tier}`}
                        key={band.tier}
                        patternUnits="userSpaceOnUse"
                        width={3}
                    >
                        <circle className="rank-chart__dot" cx={1.5} cy={1.5} r={1} />
                    </pattern>
                ))}
                {geometry.bands.map(band => (
                    <clipPath id={`${id}-band-${band.tier}`} key={band.tier}>
                        <rect
                            height={band.height}
                            width={geometry.plot.right - geometry.plot.left}
                            x={geometry.plot.left}
                            y={band.y}
                        />
                    </clipPath>
                ))}
            </defs>
            <path className="rank-chart__grid" d={geometry.grid} />
            {fill === 'halftone' ? (
                geometry.bands.map(band => (
                    <path
                        className="rank-chart__fill rank-chart__fill--halftone"
                        clipPath={`url(#${id}-band-${band.tier})`}
                        d={geometry.area}
                        fill={`url(#${id}-dots-${band.tier})`}
                        key={band.tier}
                    />
                ))
            ) : (
                <path className="rank-chart__fill rank-chart__fill--wash" d={geometry.area} />
            )}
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
                    {band.label && !compact ? (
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
                <RankChartPriceLayer plot={geometry.plot} price={price} span={geometry.span} />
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
            {best ? <circle className="rank-chart__best" cx={best.x} cy={best.y} r={3.5} /> : null}
            {end ? (
                <circle
                    className={`rank-chart__now ${tierClassName(classifyBsr(latest?.salesRank))}`}
                    cx={end.x}
                    cy={end.y}
                    r={4}
                />
            ) : null}
            {cursor ? (
                <circle className="rank-chart__hover" cx={cursor.x} cy={cursor.y} r={3} />
            ) : null}
        </svg>
    ) : null;
    return (
        <div className="rank-chart" ref={ref}>
            {drawing
                ? tooltip({
                      anchor: cursor ?? null,
                      children: drawing,
                      content: shown ? <RankChartTip point={shown} price={price} /> : null,
                      width,
                  })
                : null}
        </div>
    );
};

const nonWord = /\W/g;
