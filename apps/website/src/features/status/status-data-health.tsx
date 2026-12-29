import { Alert, Spinner } from '@heroui/react';
import { MISSING_VALUE } from '@/lib/missing-value';
import { api, type RouterOutputs } from '@/lib/trpc';
import { formatRelativeTime } from '@/lib/utils';
import { KeepaAdmissionChip } from './provider-verdict';
import { formatRankYield, formatPercent, fraction, type SystemStatus } from './status-model';
import { Headline, SegmentedBar, StatusBlock, StatusCard, StatusSection } from './status-panel';
import { StatusReliability } from './status-reliability';

type DataHealth = RouterOutputs['api']['app']['system']['dataHealth'];

export const StatusDataHealth = ({ status }: { status: SystemStatus }) => {
    const query = api.api.app.system.dataHealth.useQuery(undefined, {
        refetchInterval: 60_000,
        refetchIntervalInBackground: false,
        retry: false,
    });
    const data = query.data;
    if (!data) {
        return query.isError ? (
            <p className="text-danger">Data health didn’t load. Reload to try again.</p>
        ) : (
            <Spinner aria-label="Loading data health" size="sm" />
        );
    }
    const staleSnapshot =
        !data.snapshotAt ||
        Date.parse(status.observedAt) - Date.parse(data.snapshotAt) > 15 * 60_000;
    const staleCatalog =
        data.countedAt && Date.parse(status.observedAt) - Date.parse(data.countedAt) > 90 * 60_000;
    return (
        <div className="status-view">
            {query.isError || staleSnapshot || staleCatalog ? (
                <Alert status="warning">
                    <Alert.Indicator />
                    <Alert.Content>
                        <Alert.Title>Some counts may be out of date</Alert.Title>
                        <Alert.Description>
                            {query.isError
                                ? 'Couldn’t refresh data health.'
                                : staleSnapshot
                                  ? 'No successful stats update in 15 minutes.'
                                  : 'The last catalog count is more than 90 minutes old.'}
                        </Alert.Description>
                    </Alert.Content>
                </Alert>
            ) : null}
            <div className="status-pair status-pair--aligned">
                <RefreshHealth data={data} />
                <HistoryHealth data={data} status={status} />
            </div>
            <StatusReliability
                cutouts={data.cutouts}
                calls={status.calls}
                snapshotAt={data.snapshotAt}
            />
        </div>
    );
};

const RefreshHealth = ({ data }: { data: DataHealth }) => {
    const { backlog, countedAt, ranked, rechecks } = data;
    return (
        <StatusSection
            caption={
                countedAt ? `Counted ${formatRelativeTime(countedAt)}` : 'Hourly count pending'
            }
            title="Amazon refreshes"
        >
            <StatusCard>
                <StatusBlock title="Overdue by priority" aside="Active Merch listings">
                    <Headline
                        figures={[
                            { label: 'Daily · BSR < 200k', value: backlog?.daily ?? null },
                            { label: 'Other ranked', value: backlog?.otherRanked ?? null },
                            { label: 'Unranked', value: backlog?.unranked ?? null },
                        ]}
                    />
                </StatusBlock>
                <StatusBlock
                    title="Unranked rechecks · 24h"
                    aside={`Updated ${formatRelativeTime(data.observedAt)}`}
                >
                    <Headline
                        figures={[
                            {
                                label: 'New ranks per 1,000',
                                display: formatRankYield(ranked, rechecks),
                                value: null,
                            },
                            { label: 'Gained a rank', value: ranked },
                            { label: 'Rechecked', value: rechecks },
                        ]}
                    />
                    <p className="text-sm text-muted">
                        {rechecks
                            ? 'Includes only queued rechecks that returned a listing.'
                            : 'No measured rechecks in this window.'}
                    </p>
                </StatusBlock>
            </StatusCard>
        </StatusSection>
    );
};

const HistoryHealth = ({ data, status }: { data: DataHealth; status: SystemStatus }) => {
    const { admission, dailyPlanLoad, observed } = status.keepa;
    const eligible = status.products?.breakdown.autoTracked;
    const tracked = eligible != null && admission ? eligible - admission.waiting : null;
    const plan = observed ? dailyPlanLoad : null;
    return (
        <StatusSection title="Keepa history" caption={<KeepaAdmissionChip admission={admission} />}>
            <StatusCard>
                <StatusBlock title="Automatic tracking" aside="BSR below 1M">
                    <Headline
                        figures={[
                            {
                                display:
                                    eligible && tracked !== null
                                        ? formatPercent(fraction(tracked, eligible))
                                        : MISSING_VALUE,
                                label: 'Admitted',
                                value: tracked,
                            },
                            { label: 'Overdue', value: admission?.overdue ?? null },
                            { label: 'Queued · 2+ failures', value: data.repeatFailures },
                        ]}
                    />
                </StatusBlock>
                <StatusBlock title="Daily history budget" aside="Tokens">
                    <Headline
                        figures={[
                            {
                                label: 'Headroom',
                                value: plan?.historyHeadroom ?? null,
                                tone: plan && plan.historyHeadroom < 0 ? 'danger' : undefined,
                            },
                            { label: 'Projected', value: plan?.projectedDailyTokens ?? null },
                            { label: 'Budget', value: plan?.historyBudget ?? null },
                        ]}
                    />
                    {plan ? (
                        <SegmentedBar
                            label="Projected history tokens"
                            segments={[
                                {
                                    key: 'spent',
                                    label: 'Projected',
                                    tone: plan.historyHeadroom < 0 ? 'alert' : 'due',
                                    value: plan.projectedDailyTokens,
                                },
                            ]}
                            size="sm"
                            total={plan.historyBudget}
                        />
                    ) : (
                        <p className="text-sm text-muted">
                            Waiting for current Keepa capacity and cost.
                        </p>
                    )}
                </StatusBlock>
            </StatusCard>
        </StatusSection>
    );
};
