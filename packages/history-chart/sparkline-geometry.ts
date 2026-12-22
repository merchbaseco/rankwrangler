export interface RankPoint {
    readonly at: string;
    readonly salesRank: number;
}

export interface SparklineGeometry {
    readonly points: string;
    readonly end: { readonly x: number; readonly y: number };
    readonly xs: readonly number[];
}

export const sparklineGeometry = (
    series: readonly RankPoint[],
    {
        height,
        inset = 3,
        insetX = inset,
        insetY = inset,
        width,
    }: { height: number; inset?: number; insetX?: number; insetY?: number; width: number }
): SparklineGeometry | null => {
    const logs = series
        .filter(point => point.salesRank > 0)
        .map(point => Math.log(point.salesRank));
    if (logs.length === 0) {
        return null;
    }
    const low = Math.min(...logs);
    const high = Math.max(...logs);
    const spread = high - low || 1;
    const innerWidth = width - insetX * 2;
    const innerHeight = height - insetY * 2;
    const step = logs.length > 1 ? innerWidth / (logs.length - 1) : 0;
    const coordinates = logs.map((value, index) => ({
        x: logs.length > 1 ? insetX + index * step : insetX + innerWidth / 2,
        y: high === low ? height / 2 : insetY + ((value - low) / spread) * innerHeight,
    }));
    const single = coordinates.length === 1 ? coordinates[0] : undefined;
    const drawn = single
        ? [
              { x: insetX, y: single.y },
              { x: width - insetX, y: single.y },
          ]
        : coordinates;
    const end = drawn.at(-1) ?? { x: width - insetX, y: height / 2 };
    return {
        end,
        points: drawn.map(point => `${point.x.toFixed(1)},${point.y.toFixed(1)}`).join(' '),
        xs: coordinates.map(point => point.x),
    };
};

export const nearestSampleIndex = (xs: readonly number[], x: number): number => {
    let best = 0;
    for (let index = 1; index < xs.length; index += 1) {
        if (Math.abs((xs[index] ?? 0) - x) < Math.abs((xs[best] ?? 0) - x)) {
            best = index;
        }
    }
    return best;
};
