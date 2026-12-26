import { type SQL, sql } from 'drizzle-orm';
import { keepaHistoryMetricColumns } from '@/services/keepa-history-metrics';
import { SEASONALITY_WEEKS } from '@/services/search-seasonality';

const SERIES_TAIL = 256;
export interface SeasonalityWindow {
    start: number;
    end: number;
    weekMinutes: number;
    sampleSize: number;
}

export const improvementHistoryLateral = (productId: SQL, current: number, weekAgo: number) => {
    return sql`
        select
            (max(array[h.m, h.v]))[2] current_value,
            (max(array[h.m, h.v]) filter (where h.m <= ${weekAgo}))[2] previous_value
        from product_history_series s
        cross join lateral (
            select greatest(cardinality(s.keepa_minutes) - ${SERIES_TAIL - 1}, 1) as tail_start
        ) bounds
        cross join lateral (
            select s.keepa_minutes[bounds.tail_start] <= ${weekAgo} as trimmed
        ) probe
        cross join lateral unnest(
            case when probe.trimmed then s.keepa_minutes[bounds.tail_start:] else s.keepa_minutes end,
            case when probe.trimmed then s.keepa_values[bounds.tail_start:] else s.keepa_values end
        ) h(m, v)
        where s.product_id = ${productId} and s.source = 'keepa'
            and s.metric = ${keepaHistoryMetricColumns.bsrMain} and h.m <= ${current}`;
};

export const combinedSampleHistoryCtes = ({
    all,
    current,
    weekAgo,
    improvingSampleSize,
    seasonality,
}: {
    all: SQL;
    current: number;
    weekAgo: number;
    improvingSampleSize: number;
    seasonality: SeasonalityWindow;
}) => {
    const week = sql`case when h.m < ${seasonality.end}
        then greatest(0, (h.m - ${seasonality.start}) / ${seasonality.weekMinutes})
        else ${sql.raw(String(SEASONALITY_WEEKS))} end`;
    return sql`
        sample as materialized (
            select id, row_number() over (order by id) as rn
            from (
                select id from matched where ${all} order by id limit ${improvingSampleSize}
            ) ordered
        ),
        season_head as materialized (
            select hist.current_value, hist.previous_value, hist.minutes, hist.vals
            from sample
            cross join lateral (
                with per_week as materialized (
                    select
                        s.category_id,
                        ${week} as week,
                        max(array[h.m, h.v]) as latest,
                        max(array[h.m, h.v]) filter (where h.m <= ${weekAgo}) as previous
                    from product_history_series s
                    cross join lateral unnest(s.keepa_minutes, s.keepa_values) h(m, v)
                    where s.product_id = sample.id and s.source = 'keepa'
                        and s.metric = ${keepaHistoryMetricColumns.bsrMain} and h.m <= ${current}
                    group by s.category_id, week
                )
                select
                    imp.latest[2] current_value,
                    imp.previous[2] previous_value,
                    weekly.minutes,
                    weekly.vals
                from (select max(latest) latest, max(previous) previous from per_week) imp
                cross join (
                    select
                        array_agg(w.latest[1] order by w.latest[1]) minutes,
                        array_agg(w.latest[2] order by w.latest[1]) vals
                    from (
                        select distinct on (week) latest
                        from per_week
                        where week < ${sql.raw(String(SEASONALITY_WEEKS))}
                        order by week, latest[1] desc, category_id desc
                    ) w
                ) weekly
            ) hist
            where sample.rn <= ${seasonality.sampleSize}
        ),
        improvement as (
            select
                count(*) filter (where current_value < previous_value)::int improved,
                count(*)::int compared
            from (
                select current_value, previous_value from season_head
                union all
                select history.current_value, history.previous_value
                from sample
                cross join lateral (${improvementHistoryLateral(sql`sample.id`, current, weekAgo)}) history
                where sample.rn > ${seasonality.sampleSize}
            ) combined_improvement
            where current_value >= 0 and previous_value >= 0
        )`;
};
