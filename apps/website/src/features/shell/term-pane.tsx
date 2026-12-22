import { Kbd, ScrollShadow } from '@heroui/react';
import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

export const TermScreen = ({ children }: { children: ReactNode }) => (
    <div className="term-screen">{children}</div>
);

export const Pane = ({
    children,
    className,
    label,
}: {
    children: ReactNode;
    className?: string;
    label: string;
}) => (
    <section aria-label={label} className={cn('term-pane', className)}>
        {children}
    </section>
);

export const PaneBar = ({
    children,
    edge = 'top',
    title,
}: {
    children?: ReactNode;
    edge?: 'top' | 'bottom';
    title?: ReactNode;
}) => (
    <div className={cn('pane-bar', edge === 'bottom' && 'pane-bar--bottom')}>
        {title ? <span className="pane-bar__title">{title}</span> : null}
        {children}
    </div>
);

export const PaneBody = ({ children, className }: { children: ReactNode; className?: string }) => (
    <ScrollShadow className="min-h-0 flex-1 overflow-y-auto">
        <div className={cn('pane-body', className)}>{children}</div>
    </ScrollShadow>
);

export const PaneFilters = ({
    children,
    fill = false,
}: {
    children: ReactNode;
    fill?: boolean;
}) => (
    <ScrollShadow
        className={cn('pane-filters-scroll min-w-0', fill && 'flex-1')}
        hideScrollBar
        orientation="horizontal"
        size={24}
    >
        {children}
    </ScrollShadow>
);

export const PaneBarSpacer = () => <span aria-hidden className="flex-1" />;

export const KeyHint = ({
    children,
    isDisabled = false,
    keyLabel,
}: {
    children: ReactNode;
    isDisabled?: boolean;
    keyLabel: string;
}) => (
    <span className={cn('key-hint', isDisabled && 'opacity-50')}>
        <Kbd>
            <Kbd.Content>{keyLabel}</Kbd.Content>
        </Kbd>
        {children}
    </span>
);

export const KeyValue = ({
    children,
    className,
    label,
}: {
    children: ReactNode;
    className?: string;
    label: string;
}) => (
    <div className={cn('key-value', className)}>
        <dt>{label}</dt>
        <dd data-selectable-text>{children}</dd>
    </div>
);
