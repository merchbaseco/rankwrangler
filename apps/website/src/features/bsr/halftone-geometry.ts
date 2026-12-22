import type { RankPoint } from '@rankwrangler/history-chart/sparkline-geometry';

export interface ScorePoint {
    readonly at: string;
    readonly score: number;
}

export interface HalftoneGeometry {
    readonly line: string;
    readonly area: string;
    readonly end: { readonly x: number; readonly y: number };
    readonly xs: readonly number[];
}

export const halftoneGeometry = (
    series: readonly RankPoint[],
    size: { height: number; width: number }
): HalftoneGeometry | null =>
    halftoneValueGeometry(
        series.filter(point => point.salesRank > 0).map(point => -Math.log(point.salesRank)),
        size
    );

export const halftoneValueGeometry = (
    values: readonly number[],
    { height, width }: { height: number; width: number }
): HalftoneGeometry | null => {
    const depths = values.map(value => -value);
    if (depths.length === 0 || depths.some(value => !Number.isFinite(value))) {
        return null;
    }
    const low = Math.min(...depths);
    const high = Math.max(...depths);
    const spread = high - low;
    const left = sideInset;
    const right = width - sideInset;
    const y = (value: number) =>
        spread === 0 ? height / 2 : topInset + ((value - low) / spread) * (height - verticalSpan);
    const points =
        depths.length === 1
            ? [
                  { x: left, y: y(depths[0] ?? 0) },
                  { x: right, y: y(depths[0] ?? 0) },
              ]
            : depths.map((value, index) => ({
                  x: left + (index / (depths.length - 1)) * (right - left),
                  y: y(value),
              }));
    const first = points[0] ?? { x: left, y: height / 2 };
    const end = points.at(-1) ?? first;
    const line = `M${points.map(point => `${fixed(point.x)} ${fixed(point.y)}`).join(' L')}`;
    return {
        area: `${line} L${fixed(end.x)} ${height} L${fixed(first.x)} ${height} Z`,
        end,
        line,
        xs: points.map(point => point.x),
    };
};

const sideInset = 1;
const topInset = 3;
const verticalSpan = 7;

const fixed = (value: number) => value.toFixed(1);
