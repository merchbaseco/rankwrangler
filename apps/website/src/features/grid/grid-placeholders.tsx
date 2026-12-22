import { Skeleton } from '@heroui/react';
import type { DataGridColumn } from '@heroui-pro/react';

// WARNING: use placeholder rows, not an empty state: its cell spans hidden columns and re-flows the fixed layout.
export interface GridPlaceholder {
    readonly placeholderId: string;
}

export const isGridPlaceholder = (row: object): row is GridPlaceholder => 'placeholderId' in row;

export const gridPlaceholderRows = (count: number): GridPlaceholder[] =>
    Array.from({ length: count }, (_, index) => ({ placeholderId: `placeholder-${index}` }));

export const withGridPlaceholders = <T extends object>(
    columns: readonly DataGridColumn<T>[]
): DataGridColumn<T | GridPlaceholder>[] =>
    columns.map(
        column =>
            ({
                ...column,
                cell: (row: T | GridPlaceholder) =>
                    isGridPlaceholder(row) ? (
                        <Skeleton animationType="none" className="grid-placeholder" />
                    ) : (
                        column.cell?.(row, column)
                    ),
            }) as DataGridColumn<T | GridPlaceholder>
    );
