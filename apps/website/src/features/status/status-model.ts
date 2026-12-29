import { MISSING_VALUE } from '@/lib/missing-value';
import type { RouterOutputs } from '@/lib/trpc';

export type SystemStatus = RouterOutputs['api']['app']['system']['status'];
export type RefreshTiers = RouterOutputs['api']['app']['system']['refreshTiers'];
export type RefreshTier = RefreshTiers['keepa'][number] | RefreshTiers['spApi'][number];
type HealthCheck = Extract<SystemStatus['health'], { status: 'degraded' }>['failing'][number];
export type Provider = Exclude<HealthCheck, 'postgres'>;

export type SystemTone = 'ok' | 'attention' | 'unknown';

export const systemTone = (status: SystemStatus | undefined): SystemTone => {
    if (!status) {
        return 'unknown';
    }
    return status.health.status === 'ok' ? 'ok' : 'attention';
};

export const healthCheckLabels: Readonly<Record<HealthCheck, string>> = {
    keepa: 'Keepa',
    postgres: 'Database',
    spapi: 'SP-API',
};

export const failingChecks = (status: SystemStatus): readonly HealthCheck[] =>
    status.health.status === 'degraded' ? status.health.failing : [];

export type ProviderVerdict = 'healthy' | 'throttled' | 'failing' | 'unreachable';

export interface ProviderTotals {
    readonly calls24h: number;
    readonly errors24h: number;
    readonly throttled24h: number;
}

export const providerTotals = (status: SystemStatus, provider: Provider): ProviderTotals =>
    status.calls
        .filter(row => row.provider === provider)
        .reduce(
            (sum, row) => ({
                calls24h: sum.calls24h + row.calls24h,
                errors24h: sum.errors24h + row.errors24h,
                throttled24h: sum.throttled24h + row.throttled24h,
            }),
            { calls24h: 0, errors24h: 0, throttled24h: 0 }
        );

export const providerVerdict = (status: SystemStatus, provider: Provider): ProviderVerdict => {
    if (failingChecks(status).includes(provider)) {
        return 'unreachable';
    }
    const totals = providerTotals(status, provider);
    if (fraction(totals.errors24h, totals.calls24h) > failingShare) {
        return 'failing';
    }
    const throttled = fraction(totals.throttled24h, totals.calls24h) > throttledShare;
    return throttled ? 'throttled' : 'healthy';
};

export interface OperationUsage {
    readonly operation: string;
    readonly label: string;
    readonly calls1h: number;
    readonly hourlyLimit: number | null;
}

export const spApiOperationUsage = (status: SystemStatus): OperationUsage[] => {
    const calls = new Map(
        status.calls.filter(row => row.provider === 'spapi').map(row => [row.operation, row])
    );
    const limited = status.spApiLimits.map(limit => ({
        operation: limit.operation,
        label: operationLabel(limit.operation),
        calls1h: calls.get(limit.operation)?.calls1h ?? 0,
        hourlyLimit: limit.hourlyLimit,
    }));
    const unlimited = [...calls.values()]
        .filter(row => row.calls1h > 0 && !limited.some(item => item.operation === row.operation))
        .map(row => ({
            operation: row.operation,
            label: operationLabel(row.operation),
            calls1h: row.calls1h,
            hourlyLimit: null,
        }));
    return [...limited, ...unlimited];
};

export const dailyLoadTone = (
    share: number | null
): 'success' | 'warning' | 'danger' | undefined => {
    if (share === null) {
        return undefined;
    }
    if (share >= 0.9) {
        return 'danger';
    }
    if (share >= 0.8) {
        return 'warning';
    }
    return 'success';
};

export const fraction = (part: number, whole: number | null) =>
    whole && whole > 0 ? Math.min(1, Math.max(0, part / whole)) : 0;

export const formatRankYield = (ranked: number | null, rechecks: number | null) => {
    if (!rechecks || ranked === null) return MISSING_VALUE;
    const rate = (ranked * 1000) / rechecks;
    return rate > 0 && rate < 0.1 ? '<0.1' : formatCount(Number(rate.toFixed(1)));
};

export const formatPercent = (value: number) => {
    const percent = value * 100;
    if (percent > 0 && percent < 0.1) {
        return '<0.1%';
    }
    return percent < 10 ? `${Number(percent.toFixed(1))}%` : `${Math.round(percent)}%`;
};

export const formatCount = (value: number) => countFormatter.format(value);

export interface WorkUsage {
    readonly workClass: string;
    readonly label: string;
    readonly tokens: number;
}

export const keepaWorkUsage = (keepa: SystemStatus['keepa']): WorkUsage[] => {
    const spent = new Map(keepa.spentLastHour.map(row => [row.workClass, row.tokens]));
    const named = [...keepaWorkLabels].map(([workClass, label]) => ({
        workClass,
        label,
        tokens: Math.round(spent.get(workClass) ?? 0),
    }));
    const unnamed = keepa.spentLastHour
        .filter(row => !keepaWorkLabels.has(row.workClass))
        .map(row => ({
            workClass: row.workClass,
            label: row.workClass,
            tokens: Math.round(row.tokens),
        }));
    return [...named, ...unnamed];
};

export const operationLabel = (operation: string) => {
    const named = operationNames[operation];
    if (named) {
        return named;
    }
    const words = operation.split('.').slice(1).join(' ').replace(/[-_]/g, ' ').trim();
    return words ? words.charAt(0).toUpperCase() + words.slice(1) : operation;
};

const failingShare = 0.05;
const throttledShare = 0.01;

const operationNames: Readonly<Record<string, string>> = {
    'spapi.reports.create': 'Report requests',
    'spapi.reports.download': 'Report downloads',
    'spapi.reports.get': 'Report polls',
    'spapi.reports.getDocument': 'Report links',
};

const countFormatter = new Intl.NumberFormat('en-US');

const keepaWorkLabels: ReadonlyMap<string, string> = new Map([
    ['head', 'Keyword checks'],
    ['history', 'Sales history'],
    ['interactive', 'Live lookups'],
    ['discovery', 'Discovery'],
]);
