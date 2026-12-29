import { Alert, Chip, Spinner, Tabs } from '@heroui/react';
import { Navigate, useSearchParams } from 'react-router-dom';
import { useAdminAccess } from '@/hooks/use-admin-access';
import { StatusDataHealth } from './status-data-health';
import { StatusEvents } from './status-events';
import { StatusKeywordDiscovery } from './status-keyword-discovery';
import { StatusKeywords } from './status-keywords';
import { failingChecks, healthCheckLabels, type SystemStatus } from './status-model';
import { StatusProducts } from './status-products';
import { StatusProviders } from './status-providers';
import { StatusSalesCurve } from './status-sales-curve';
import { useRefreshTiers } from './use-refresh-tiers';
import { useSystemStatus } from './use-system-status';

export const StatusPage = () => {
    const access = useAdminAccess();
    if (access.isLoading) {
        return <PageSpinner />;
    }
    return access.isAdmin ? <StatusViews /> : <Navigate replace to="/explore" />;
};

const StatusViews = () => {
    const status = useSystemStatus();
    const [params, setParams] = useSearchParams();
    const failingOperations = status.data?.calls.filter(
        call => (call.errorHours24h ?? 0) >= 2 && call.errors24h === call.calls24h
    ).length;
    const view = params.get('view') === 'health' ? 'health' : 'overview';
    return (
        <div className="status-page">
            <div className="status-page__inner">
                <h1 className="sr-only">System status</h1>
                <Tabs
                    align="start"
                    selectedKey={view}
                    onSelectionChange={key => {
                        const next = new URLSearchParams(params);
                        if (key === 'health') next.set('view', 'health');
                        else next.delete('view');
                        setParams(next);
                    }}
                >
                    <Tabs.ListContainer className="max-w-fit">
                        <Tabs.List aria-label="Stats">
                            <Tabs.Tab id="overview">
                                Overview
                                <Tabs.Indicator />
                            </Tabs.Tab>
                            <Tabs.Tab id="health">
                                Data health
                                {failingOperations ? (
                                    <Chip color="warning" size="sm" variant="soft">
                                        {failingOperations} failing
                                    </Chip>
                                ) : null}
                                <Tabs.Indicator />
                            </Tabs.Tab>
                        </Tabs.List>
                    </Tabs.ListContainer>
                    {status.data ? <HealthAlert status={status.data} /> : null}
                    {status.isError ? (
                        <p className="text-danger">Couldn’t update system status.</p>
                    ) : null}
                    <Tabs.Panel id="overview">
                        <div className="status-view">
                            {status.data ? (
                                <Overview status={status.data} />
                            ) : status.isLoading ? (
                                <PageSpinner />
                            ) : null}
                            <StatusEvents />
                        </div>
                    </Tabs.Panel>
                    <Tabs.Panel id="health">
                        {status.data ? (
                            <StatusDataHealth status={status.data} />
                        ) : status.isLoading ? (
                            <PageSpinner />
                        ) : null}
                    </Tabs.Panel>
                </Tabs>
            </div>
        </div>
    );
};

const Overview = ({ status }: { status: SystemStatus }) => {
    const tiers = useRefreshTiers();
    return (
        <>
            <div className="status-pair status-pair--aligned">
                <StatusProducts status={status} />
                <StatusKeywords />
            </div>
            <StatusProviders status={status} tiers={tiers.data} />
            <StatusSalesCurve />
            <StatusKeywordDiscovery status={status} />
        </>
    );
};

const HealthAlert = ({ status }: { status: SystemStatus }) => {
    const failing = failingChecks(status);
    if (failing.length === 0) {
        return null;
    }
    return (
        <Alert status="warning">
            <Alert.Indicator />
            <Alert.Content>
                <Alert.Title>
                    {failing.map(check => healthCheckLabels[check]).join(', ')}{' '}
                    {failing.length === 1 ? 'is' : 'are'} unreachable
                </Alert.Title>
            </Alert.Content>
        </Alert>
    );
};

const PageSpinner = () => (
    <div aria-busy="true" className="flex min-h-40 items-center justify-center">
        <Spinner size="sm" />
    </div>
);
