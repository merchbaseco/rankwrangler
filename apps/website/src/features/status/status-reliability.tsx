import { Button, useMediaQuery } from '@heroui/react';
import { DataGrid, type DataGridColumn } from '@heroui-pro/react';
import { useState } from 'react';
import { MISSING_VALUE } from '@/lib/missing-value';
import { formatRelativeTime } from '@/lib/utils';
import { formatCount, operationLabel, type SystemStatus } from './status-model';
import { StatusCard, StatusSection } from './status-panel';

type Calls = SystemStatus['calls'][number];

export const StatusReliability = ({
    calls,
    cutouts,
    snapshotAt,
}: {
    calls: Calls[];
    cutouts: { attempts: number; errors: number };
    snapshotAt: string | null;
}) => {
    const wide = useMediaQuery('(min-width: 48rem)', { initializeWithValue: true });
    const [showAll, setShowAll] = useState(false);
    const rows = calls
        .filter(call => showAll || call.errors24h || call.throttled24h)
        .sort(
            (a, b) =>
                (b.errorHours24h ?? 0) - (a.errorHours24h ?? 0) ||
                b.errors24h - a.errors24h ||
                b.throttled24h - a.throttled24h
        );
    return (
        <StatusSection
            title="Provider reliability"
            caption={
                <span className="inline-flex items-center gap-2">
                    24h ·{' '}
                    {snapshotAt ? `Updated ${formatRelativeTime(snapshotAt)}` : 'Update pending'}
                    {calls.length ? (
                        <Button onPress={() => setShowAll(!showAll)} size="sm" variant="outline">
                            {showAll ? 'Issues only' : 'Show all calls'}
                        </Button>
                    ) : null}
                </span>
            }
        >
            <StatusCard>
                {rows.length ? (
                    <>
                        <DataGrid
                            aria-label="Provider calls by operation"
                            className="hairline-grid"
                            columns={wide ? columns : phoneColumns}
                            data={rows}
                            getRowId={row => row.operation}
                            variant="secondary"
                        />
                        <p className="text-muted text-sm">
                            Error hours count distinct one-hour periods with failures. Throttles are
                            counted separately.
                        </p>
                    </>
                ) : (
                    <p className="text-muted text-sm">
                        {calls.length
                            ? 'No errors or throttles in recorded calls.'
                            : 'No provider calls recorded.'}
                    </p>
                )}
                <div className="status-card__header">
                    <h3 className="status-block__title">Cloudflare cutouts · 7 days</h3>
                    {cutouts.attempts ? (
                        <span
                            className={
                                cutouts.errors === cutouts.attempts
                                    ? 'text-sm text-danger'
                                    : 'text-sm'
                            }
                        >
                            {formatCount(cutouts.errors)} of {formatCount(cutouts.attempts)} calls
                            failed
                        </span>
                    ) : (
                        <span className="status-card__aside">No recorded attempts</span>
                    )}
                </div>
            </StatusCard>
        </StatusSection>
    );
};

const names: Record<string, string> = {
    spapi: 'SP-API',
    keepa: 'Keepa',
    cloudflare: 'Cloudflare',
    amazonAutocomplete: 'Amazon',
    gemini: 'Gemini',
    typesafe: 'TypeSafe',
};

const columns: DataGridColumn<Calls>[] = [
    {
        header: 'Operation',
        id: 'operation',
        isRowHeader: true,
        cell: row => (
            <div>
                <span>{operationLabel(row.operation)}</span>
                <div className="text-muted">{names[row.provider] ?? row.provider}</div>
            </div>
        ),
    },
    {
        header: 'Errors / calls',
        id: 'errors',
        align: 'end',
        cell: row => (
            <span className="font-mono tabular-nums">
                <span className={row.errors24h === row.calls24h ? 'text-danger' : undefined}>
                    {formatCount(row.errors24h)}
                </span>
                <span className="text-muted"> / {formatCount(row.calls24h)}</span>
            </span>
        ),
    },
    {
        header: 'Error hours',
        id: 'hours',
        align: 'end',
        cell: row => row.errorHours24h ?? MISSING_VALUE,
    },
    {
        header: 'Throttled',
        id: 'throttled',
        align: 'end',
        cell: row => formatCount(row.throttled24h),
    },
];

const phoneColumns: DataGridColumn<Calls>[] = [
    columns[0],
    {
        header: 'Errors / calls',
        id: 'issues',
        align: 'end',
        cell: row => (
            <div className="tabular-nums">
                {formatCount(row.errors24h)} / {formatCount(row.calls24h)}
                <div className="text-muted">
                    {row.errorHours24h ?? MISSING_VALUE}h · {formatCount(row.throttled24h)}{' '}
                    throttled
                </div>
            </div>
        ),
    },
];
