import { Tooltip } from '@heroui/react';
import { KPI } from '@heroui-pro/react/kpi';
import type { ReactNode } from 'react';
import { MISSING_VALUE } from '@/lib/missing-value';
import { cn } from '@/lib/utils';

export const GridKpi = ({
    actions,
    band,
    dot,
    figure,
    hint,
    span,
    suffix,
    title,
}: {
    actions?: ReactNode;
    band?: ReactNode | false;
    dot?: string;
    figure: ReactNode;
    hint?: ReactNode;
    span: string;
    suffix?: ReactNode;
    title: ReactNode;
}) => (
    <KPI className={cn('grid-kpi', `grid-kpi--${span}`)}>
        <KPI.Header>
            {dot ? <span aria-hidden className={cn('kpi-dot', dot)} /> : null}
            {hint ? (
                <Tooltip delay={300}>
                    <Tooltip.Trigger className="grid-kpi__hinted">
                        <KPI.Title>{title}</KPI.Title>
                    </Tooltip.Trigger>
                    <Tooltip.Content className="grid-kpi__hint" placement="bottom">
                        {hint}
                    </Tooltip.Content>
                </Tooltip>
            ) : (
                <KPI.Title>{title}</KPI.Title>
            )}
            {actions}
        </KPI.Header>
        <KPI.Content>
            {figure}
            {suffix ? <span className="grid-kpi__suffix">{suffix}</span> : null}
        </KPI.Content>
        {band === false ? null : (band ?? <span aria-hidden className="grid-kpi__hatch" />)}
    </KPI>
);

export const KpiFigure = ({
    format = 'count',
    value,
}: {
    format?: 'average' | 'count' | 'compact' | 'percent' | 'rank' | 'rankExact';
    value: number | null;
}) => {
    if (value === null) {
        return <KPI.Value value={0}>{() => MISSING_VALUE}</KPI.Value>;
    }
    switch (format) {
        case 'compact':
            return <KPI.Value maximumFractionDigits={1} notation="compact" value={value} />;
        case 'percent':
            return <KPI.Value maximumFractionDigits={0} style="percent" value={value} />;
        case 'rank':
            return (
                <KPI.Value maximumFractionDigits={0} notation="compact" value={value}>
                    {formatted => `#${formatted}`}
                </KPI.Value>
            );
        case 'average':
            return <KPI.Value maximumFractionDigits={value < 10 ? 1 : 0} value={value} />;
        case 'rankExact':
            return (
                <KPI.Value maximumFractionDigits={0} value={value}>
                    {formatted => `#${formatted}`}
                </KPI.Value>
            );
        case 'count':
            return <KPI.Value maximumFractionDigits={0} value={value} />;
        default:
            return format satisfies never;
    }
};
