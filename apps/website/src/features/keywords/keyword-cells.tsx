import { Chip, Meter, ProgressCircle } from '@heroui/react';
import { MISSING_VALUE } from '@/lib/missing-value';
import { CursorTooltip } from '@/components/ui/cursor-tooltip';
import { formatBsr, formatCount } from '@rankwrangler/history-chart/bsr-format';
import {
    bsrTierDefinitions,
    classifyBsr,
    rankStrength,
    tierClassName,
} from '@rankwrangler/history-chart/bsr-tier';
import { SHELF_SIZE } from '@/features/bsr/top-ten-shelf';
import { WeekDots } from '@/features/bsr/week-dots';
import { useDensity } from '@/hooks/use-density';
import { cn } from '@/lib/utils';
import { heatDisplay, isRatedHeat, type KeywordRow, type RankedKeywordRow } from './keyword-model';

export const keywordRowIdAttribute = 'data-keyword-row-id';

export const KeywordRankCell = ({ row }: { row: RankedKeywordRow }) => (
    <span className="grid-figure grid-figure--muted" {...{ [keywordRowIdAttribute]: row.id }}>
        {row.position.toLocaleString('en-US')}
    </span>
);

export const KeywordCell = ({ row }: { row: KeywordRow }) => (
    <CursorTooltip content={row.term} triggerClassName="flex min-w-0">
        <span className="keyword-cell" data-selectable-text>
            {row.term}
        </span>
    </CursorTooltip>
);

export const ScoreCell = ({
    row,
}: {
    row: Pick<KeywordRow, 'heat' | 'score' | 'searchFrequencyRank'>;
}) => {
    const rank =
        row.searchFrequencyRank === null
            ? null
            : `#${row.searchFrequencyRank.toLocaleString('en-US')}`;
    const rankTip = rank ? ` · Brand Analytics search frequency rank ${rank}` : '';
    if (row.score === null) {
        return rank ? (
            <CursorTooltip content={`Not scored yet${rankTip}`} triggerClassName="inline-flex">
                <span className="text-muted">BA {rank}</span>
            </CursorTooltip>
        ) : (
            <span className="text-muted">Unrated</span>
        );
    }
    const score = Math.round(row.score);
    return (
        <CursorTooltip
            content={`Score ${score} of 100${isRatedHeat(row.heat) ? ` · ${heatDisplay[row.heat].label}` : ''}${rankTip}`}
            triggerClassName="inline-flex"
        >
            <span className="score-cell">
                <ProgressCircle
                    aria-label={`Score ${score} of 100`}
                    color="accent"
                    size="sm"
                    value={score}
                >
                    <ProgressCircle.Track>
                        <ProgressCircle.TrackCircle />
                        <ProgressCircle.FillCircle />
                    </ProgressCircle.Track>
                </ProgressCircle>
                <span className="grid-figure">{score}</span>
                {isRatedHeat(row.heat) ? (
                    <span className="max-md:hidden">
                        <Chip color={heatChipColor[row.heat]} size="sm" variant="soft">
                            {heatDisplay[row.heat].label}
                        </Chip>
                    </span>
                ) : null}
            </span>
        </CursorTooltip>
    );
};

export const WeeksCell = ({ row }: { row: Pick<KeywordRow, 'scoreTrend12w'> }) => {
    const { density } = useDensity();
    return density === 'compact' ? (
        <WeekDots height={16} series={row.scoreTrend12w} width={64} />
    ) : (
        <WeekDots height={30} series={row.scoreTrend12w} width={112} />
    );
};

export const MedianBsrCell = ({
    medianBsr,
    asOfLastCheck = false,
}: {
    medianBsr: number | null;
    asOfLastCheck?: boolean;
}) => {
    if (medianBsr === null) {
        return <span className="text-muted">{MISSING_VALUE}</span>;
    }
    const tier = classifyBsr(medianBsr);
    return (
        <CursorTooltip
            content={`${formatBsr(medianBsr)} median BSR of the top 10 · ${bsrTierDefinitions[tier].label}${asOfLastCheck ? ' · as of the last check' : ''}`}
            triggerClassName="flex w-full"
        >
            <span className={cn('median-cell', tierClassName(tier))}>
                <Meter
                    aria-label={`Median shelf BSR ${formatBsr(medianBsr)}`}
                    value={Math.round((rankStrength(medianBsr) ?? 0) * 100)}
                >
                    <Meter.Track>
                        <Meter.Fill />
                    </Meter.Track>
                </Meter>
                <span aria-hidden className="median-cell__dot" />
                <span className="median-cell__figure">{formatBsr(medianBsr)}</span>
            </span>
        </CursorTooltip>
    );
};

export const FreshCell = ({
    value,
    asOfLastCheck = false,
}: {
    value: number;
    asOfLastCheck?: boolean;
}) => {
    const figure = (
        <span className="grid-figure">
            {value}
            <span className="text-muted">/{SHELF_SIZE}</span>
        </span>
    );
    return asOfLastCheck ? (
        <CursorTooltip content="New designs on the shelf as of the last check">{figure}</CursorTooltip>
    ) : (
        figure
    );
};

export const CountCell = ({ value }: { value: number }) => (
    <span className="grid-figure">{formatCount(value)}</span>
);

const heatChipColor = {
    cold: 'default',
    hot: 'danger',
    warm: 'warning',
} as const;
