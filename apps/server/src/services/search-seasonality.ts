import { keepaHistoryPointAt, lastKeepaMinuteAt } from './keepa-history-series';

export const SEASONALITY_WEEKS = 52;
const DAY_MS = 86_400_000;

export type SeasonalityWeek = {
    start: string;
    sales: number | null;
    designs: number;
};

export type SearchSeasonality = {
    sampled: number;
    weeks: SeasonalityWeek[];
};

export type SeasonalitySeries = {
    readonly keepaMinutes: readonly number[];
    readonly values: readonly number[];
};

export const seasonalityStart = (now: Date) =>
    new Date(todayStart(now) - SEASONALITY_WEEKS * 7 * DAY_MS);

export const bucketSeasonality = (
    series: readonly SeasonalitySeries[],
    weeklySales: (bsr: number) => number,
    now: Date
): SearchSeasonality | null => {
    const points = series.map(entry =>
        entry.keepaMinutes.map((keepaMinutes, index) => ({
            keepaMinutes,
            value: entry.values[index] ?? -1,
        }))
    );
    const contributed = new Set<number>();
    const first = seasonalityStart(now).getTime();
    const weeks = Array.from({ length: SEASONALITY_WEEKS }, (_, index): SeasonalityWeek => {
        const start = first + index * 7 * DAY_MS;
        const minute = lastKeepaMinuteAt(new Date(start + 7 * DAY_MS - 1));
        let sales = 0;
        let designs = 0;
        points.forEach((design, designIndex) => {
            const point = keepaHistoryPointAt(design, minute);
            if (!point || point.value < 1) return;
            sales += weeklySales(point.value);
            designs += 1;
            contributed.add(designIndex);
        });
        return {
            start: new Date(start).toISOString().slice(0, 10),
            sales: designs ? Math.round(sales) : null,
            designs,
        };
    });
    return contributed.size ? { sampled: contributed.size, weeks } : null;
};

const todayStart = (now: Date) =>
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
