import type { DataGridColumn } from '@heroui-pro/react';
import type { ReactNode } from 'react';

export type GridColumnPriority = 'wide' | 'secondary';

export const gridColumn = <T>(
    id: string,
    header: string,
    cell: (row: T) => ReactNode,
    options: {
        align?: 'end';
        allowsSorting?: boolean;
        isRowHeader?: boolean;
        priority?: GridColumnPriority;
    } = {}
): DataGridColumn<T> => {
    const className = [
        'grid-col',
        `grid-col--${id}`,
        options.priority && `grid-col--${options.priority}`,
    ]
        .filter(Boolean)
        .join(' ');
    return {
        align: options.align,
        allowsSorting: options.allowsSorting,
        cell,
        cellClassName: className,
        header,
        headerClassName: className,
        id,
        isRowHeader: options.isRowHeader,
    };
};
