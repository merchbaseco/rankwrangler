import { type SQL, sql } from 'drizzle-orm';
import { keepaHistoryMetricColumns } from '@/services/keepa-history-metrics';
import { SEASONALITY_WEEKS } from '@/services/search-seasonality';

export interface SeasonalityWindow {
    start: number;
    end: number;
    weekMinutes: number;
    sampleSize: number;
}

// WARNING: Signed int32 ranks include -1. Bias the low word so max(point) orders by minute, then by signed rank for ties.
const point = sql`((h.m::bigint << 32) + (h.v::bigint + 2147483648))`;
const unpackMinute = (packed: SQL) => sql`((${packed}) >> 32)::int`;
const unpackValue = (packed: SQL) => sql`(((${packed}) & 4294967295) - 2147483648)::int`;

const IMPROVING_TAIL = 64;

const improvementPoints = (series: 's' | 'r', weekAgo: number) => {
    const minutes = sql`${sql.identifier(series)}.keepa_minutes`;
    const values = sql`${sql.identifier(series)}.keepa_values`;
    return sql`
        lateral (
            select greatest(cardinality(${minutes}) - ${IMPROVING_TAIL - 1}, 1) as i
        ) tail
        cross join lateral unnest(
            case when ${minutes}[tail.i] <= ${weekAgo} then ${minutes}[tail.i:] else ${minutes} end,
            case when ${minutes}[tail.i] <= ${weekAgo} then ${values}[tail.i:] else ${values} end
        ) h(m, v)`;
};

export const batchedImprovementCtes = ({
    all,
    current,
    weekAgo,
    improvingSampleSize,
}: {
    all: SQL;
    current: number;
    weekAgo: number;
    improvingSampleSize: number;
}) => {
    return sql`
        sample as materialized (
            select id from matched where ${all} order by id limit ${improvingSampleSize}
        ),
        improvement as (
            select
                count(*) filter (where cur_v < prev_v)::int improved,
                count(*)::int compared
            from (
                select
                    ${unpackValue(sql`max(t.latest)`)} cur_v,
                    ${unpackValue(sql`max(t.previous)`)} prev_v
                from product_history_series s
                cross join lateral (
                    select
                        max(${point}) as latest,
                        max(${point}) filter (where h.m <= ${weekAgo}) as previous
                    from ${improvementPoints('s', weekAgo)}
                    where h.m <= ${current}
                ) t
                where s.product_id = any(array(select id from sample))
                    and s.source = 'keepa'
                    and s.metric = ${keepaHistoryMetricColumns.bsrMain}
                group by s.product_id
            ) per_product
            where cur_v >= 0 and prev_v >= 0
        )`;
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
        hist_rows as materialized (
            select s.product_id, sample.rn, s.category_id, s.keepa_minutes, s.keepa_values
            from product_history_series s
            join sample on sample.id = s.product_id
            where s.product_id = any(array(select id from sample))
                and s.source = 'keepa'
                and s.metric = ${keepaHistoryMetricColumns.bsrMain}
        ),
        season_weeks as materialized (
            select r.product_id, r.category_id, w.week, w.latest, w.previous
            from hist_rows r
            cross join lateral (
                select
                    ${week} as week,
                    max(${point}) as latest,
                    max(${point}) filter (where h.m <= ${weekAgo}) as previous
                from unnest(r.keepa_minutes, r.keepa_values) h(m, v)
                where h.m <= ${current}
                group by 1
            ) w
            where r.rn <= ${seasonality.sampleSize}
        ),
        season_series as (
            select
                product_id,
                array_agg(${unpackMinute(sql`latest`)} order by week) minutes,
                array_agg(${unpackValue(sql`latest`)} order by week) vals
            from (
                select distinct on (product_id, week) product_id, week, latest
                from season_weeks
                where week < ${sql.raw(String(SEASONALITY_WEEKS))}
                order by product_id, week, (latest >> 32) desc, category_id desc
            ) w
            group by product_id
        ),
        improvement as (
            select
                count(*) filter (where cur_v < prev_v)::int improved,
                count(*)::int compared
            from (
                select
                    ${unpackValue(sql`max(latest)`)} cur_v,
                    ${unpackValue(sql`max(previous)`)} prev_v
                from season_weeks
                group by product_id
                union all
                select
                    ${unpackValue(sql`max(t.latest)`)} cur_v,
                    ${unpackValue(sql`max(t.previous)`)} prev_v
                from hist_rows r
                cross join lateral (
                    select
                        max(${point}) as latest,
                        max(${point}) filter (where h.m <= ${weekAgo}) as previous
                    from ${improvementPoints('r', weekAgo)}
                    where h.m <= ${current}
                ) t
                where r.rn > ${seasonality.sampleSize}
                group by r.product_id
            ) combined_improvement
            where cur_v >= 0 and prev_v >= 0
        )`;
};

export const batchedSeasonalityQuery = ({
    matchedQuery,
    seasonality,
}: {
    matchedQuery: SQL;
    seasonality: SeasonalityWindow;
}) => {
    return sql`
        with sample as materialized (
            select id from (${matchedQuery}) matched
            order by id limit ${seasonality.sampleSize}
        ),
        per_week as (
            select s.product_id, s.category_id, w.week, w.latest
            from product_history_series s
            cross join lateral (
                select
                    greatest(0, (h.m - ${seasonality.start}) / ${seasonality.weekMinutes}) as week,
                    max(${point}) as latest
                from unnest(s.keepa_minutes, s.keepa_values) h(m, v)
                where h.m < ${seasonality.end}
                group by 1
            ) w
            where s.product_id = any(array(select id from sample))
                and s.source = 'keepa'
                and s.metric = ${keepaHistoryMetricColumns.bsrMain}
        )
        select
            array_agg(${unpackMinute(sql`latest`)} order by week) minutes,
            array_agg(${unpackValue(sql`latest`)} order by week) vals
        from (
            select distinct on (product_id, week) product_id, week, latest
            from per_week
            order by product_id, week, (latest >> 32) desc, category_id desc
        ) w
        group by product_id
        order by product_id`;
};
