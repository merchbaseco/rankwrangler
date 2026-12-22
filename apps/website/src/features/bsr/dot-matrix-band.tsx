import { type PointerEvent, type ReactNode, useMemo, useState } from 'react';
import { CursorTooltip } from '@/components/ui/cursor-tooltip';
import { useElementWidth } from '@rankwrangler/history-chart/use-element-width';
import { useTheme } from '@/hooks/use-theme';
import { cn } from '@/lib/utils';
import { bandValueIndex, dotMatrixGeometry } from './dot-matrix-geometry';

export const DotMatrixBand = ({
    axis,
    height = 58,
    ink = 'accent',
    keyClass,
    keys,
    label,
    scope,
    tooltip,
    values,
}: {
    axis?: readonly [ReactNode, ReactNode];
    height?: number;
    ink?: 'accent' | 'steady' | 'elite' | 'tier';
    keyClass?: (key: string) => string;
    keys?: readonly string[];
    label?: string;
    scope?: string;
    tooltip?: (index: number) => ReactNode;
    values: readonly (number | null)[];
}) => {
    const [hovered, setHovered] = useState<number | null>(null);
    const { ref, width } = useElementWidth<HTMLSpanElement>();
    const radius = useTheme().resolvedTheme === 'dark' ? 1.5 : 1.9;
    const band = useMemo(
        () => dotMatrixGeometry(values, { height, keys, radius, width }),
        [values, height, keys, radius, width]
    );
    const handlePointerMove = (event: PointerEvent<SVGSVGElement>) => {
        const bounds = event.currentTarget.getBoundingClientRect();
        setHovered(
            bandValueIndex(event.clientX - bounds.left, {
                columns: band.columns,
                count: values.length,
            })
        );
    };
    const drawing = (
        <svg
            aria-hidden={label ? undefined : true}
            aria-label={label}
            className={cn('dot-band__svg', !keys && `band-ink-${ink}`)}
            height={height}
            onPointerLeave={() => setHovered(null)}
            onPointerMove={tooltip ? handlePointerMove : undefined}
            role={label ? 'img' : undefined}
            viewBox={band.viewBox}
            width={width}
        >
            <path className="dot-band__off" d={band.off} />
            {band.on.map(group => (
                <path
                    className={cn('dot-band__on', keys && keyClass?.(group.key))}
                    d={group.d}
                    key={group.key}
                />
            ))}
        </svg>
    );
    const content = tooltip ? tooltip(hovered ?? 0) : null;
    return (
        <span className={cn('dot-band', scope)} ref={ref}>
            {tooltip ? (
                <CursorTooltip content={content} triggerClassName="block">
                    {drawing}
                </CursorTooltip>
            ) : (
                drawing
            )}
            {axis ? (
                <span aria-hidden className="dot-band__axis">
                    <span>{axis[0]}</span>
                    <span>{axis[1]}</span>
                </span>
            ) : null}
        </span>
    );
};
