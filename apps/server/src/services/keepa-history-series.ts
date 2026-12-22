const KEEPA_MINUTE_EPOCH_OFFSET = 21_564_000;
const MINUTE_MS = 60_000;

export const KEEPA_MISSING_VALUE = -1;

export type KeepaHistorySeries = {
    readonly metric: string;
    readonly categoryId: number;
    readonly keepaMinutes: readonly number[];
    // WARNING: Prices are in minor units. A negative value means missing (no offer, no rank), not a number.
    readonly values: readonly number[];
};

export type KeepaHistoryPoint = {
    readonly metric: string;
    readonly categoryId: number;
    readonly observedAt: Date;
    readonly keepaMinutes: number;
    readonly valueInt: number | null;
    readonly isMissing: boolean;
};

export const dateToKeepaMinute = (date: Date) =>
    Math.round(date.getTime() / MINUTE_MS) - KEEPA_MINUTE_EPOCH_OFFSET;

export const keepaMinuteToDate = (keepaMinutes: number) =>
    new Date((keepaMinutes + KEEPA_MINUTE_EPOCH_OFFSET) * MINUTE_MS);

export const lastKeepaMinuteAt = (date: Date) =>
    Math.floor(date.getTime() / MINUTE_MS) - KEEPA_MINUTE_EPOCH_OFFSET;

export const buildKeepaHistorySeries = (
    metric: string,
    categoryId: number,
    pairs: Iterable<readonly [number, number]>
): KeepaHistorySeries | null => {
    const byMinute = new Map<number, number>();
    for (const [keepaMinutes, value] of pairs) {
        if (Number.isFinite(keepaMinutes) && Number.isFinite(value)) {
            byMinute.set(keepaMinutes, value);
        }
    }
    if (byMinute.size === 0) return null;

    const keepaMinutes = [...byMinute.keys()].sort((left, right) => left - right);
    return {
        metric,
        categoryId,
        keepaMinutes,
        values: keepaMinutes.map(minute => byMinute.get(minute) as number),
    };
};

export const parseKeepaInterleavedSeries = (
    metric: string,
    categoryId: number,
    interleaved: readonly number[] | undefined
) => {
    if (!interleaved) return null;
    const pairs: [number, number][] = [];
    for (let index = 0; index + 1 < interleaved.length; index += 2) {
        pairs.push([interleaved[index], interleaved[index + 1]]);
    }
    return buildKeepaHistorySeries(metric, categoryId, pairs);
};

export const decodeKeepaHistorySeries = (series: KeepaHistorySeries): KeepaHistoryPoint[] =>
    series.keepaMinutes.map((keepaMinutes, index) => {
        const value = series.values[index];
        const isMissing = value === undefined || value < 0;
        return {
            metric: series.metric,
            categoryId: series.categoryId,
            observedAt: keepaMinuteToDate(keepaMinutes),
            keepaMinutes,
            valueInt: isMissing ? null : value,
            isMissing,
        };
    });

export const decodeKeepaHistorySeriesList = (seriesList: readonly KeepaHistorySeries[]) =>
    seriesList
        .flatMap(decodeKeepaHistorySeries)
        .sort(
            (left, right) =>
                left.keepaMinutes - right.keepaMinutes || left.categoryId - right.categoryId
        );

export const selectKeepaHistoryWindow = <Point extends { observedAt: Date }>(
    points: readonly Point[],
    { startAt, endAt, limit }: { startAt?: Date; endAt?: Date; limit: number }
): Point[] => {
    if (!startAt && !endAt) return limit > 0 ? points.slice(-limit) : [];

    const startMs = startAt?.getTime() ?? Number.NEGATIVE_INFINITY;
    const endMs = endAt?.getTime() ?? Number.POSITIVE_INFINITY;
    const window: Point[] = [];
    let carry: Point | undefined;
    for (const point of points) {
        const at = point.observedAt.getTime();
        if (at < startMs) carry = point;
        else if (at <= endMs) window.push(point);
    }
    return carry ? [carry, ...window] : window;
};

export const keepaHistoryPointAt = <Point extends { keepaMinutes: number }>(
    points: readonly Point[],
    keepaMinute: number
): Point | undefined => {
    let low = 0;
    let high = points.length;
    while (low < high) {
        const middle = (low + high) >>> 1;
        if (points[middle].keepaMinutes <= keepaMinute) low = middle + 1;
        else high = middle;
    }
    return low > 0 ? points[low - 1] : undefined;
};

export const lowestKeepaPoint = (series: KeepaHistorySeries): number[] => {
    let best: number[] = [];
    for (const [index, value] of series.values.entries()) {
        const minute = series.keepaMinutes[index];
        if (value < 0 || minute === undefined) continue;
        if (best.length === 0 || value < best[0]) best = [value, minute];
    }
    return best;
};
