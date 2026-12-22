export interface DotMatrixGeometry {
    readonly off: string;
    readonly on: readonly { readonly key: string; readonly d: string }[];
    readonly viewBox: string;
    readonly columns: number;
}

export const dotMatrixGeometry = (
    values: readonly (number | null)[],
    {
        gap = 6,
        height,
        keys,
        radius = 1.5,
        width,
    }: {
        gap?: number;
        height: number;
        keys?: readonly string[];
        radius?: number;
        width: number;
    }
): DotMatrixGeometry => {
    const columns = Math.floor(width / gap);
    const rows = Math.floor(height / gap);
    const lit = new Map<string, string>();
    let off = '';
    for (let column = 0; column < columns && values.length > 0; column++) {
        const index = Math.min(values.length - 1, Math.floor((column * values.length) / columns));
        const value = values[index];
        const key = keys?.[index] ?? 'on';
        const litRows =
            value === null || value === undefined
                ? 0
                : Math.max(1, Math.round(Math.min(1, Math.max(0, value)) * rows));
        for (let row = 0; row < rows; row++) {
            const dot = circle((column + 0.5) * gap, height - (row + 0.5) * gap, radius);
            if (row < litRows) {
                lit.set(key, (lit.get(key) ?? '') + dot);
            } else {
                off += dot;
            }
        }
    }
    return {
        columns,
        off,
        on: [...lit].map(([key, d]) => ({ d, key })),
        viewBox: `0 0 ${width} ${height}`,
    };
};

export const bandValueIndex = (
    x: number,
    { columns, count, gap = 6 }: { columns: number; count: number; gap?: number }
): number | null => {
    if (count === 0 || columns === 0 || x < 0) {
        return null;
    }
    const column = Math.min(columns - 1, Math.floor(x / gap));
    return Math.min(count - 1, Math.floor((column * count) / columns));
};

export const bandLevels = (counts: readonly number[]): number[] => {
    const max = Math.max(0, ...counts);
    return counts.map(count => (max > 0 ? Math.sqrt(count / max) : 0));
};

export const seriesLevels = (values: readonly number[]): number[] => {
    if (values.length === 0) {
        return [];
    }
    const low = Math.min(...values);
    const spread = Math.max(...values) - low;
    return values.map(
        value => floorLevel + (1 - floorLevel) * (spread > 0 ? (value - low) / spread : 1)
    );
};

const floorLevel = 0.12;

export const bandMeter = (share: number | null, columns = 100): (number | null)[] =>
    share === null
        ? []
        : Array.from({ length: columns }, (_, index) =>
              index < Math.round(Math.min(1, Math.max(0, share)) * columns) ? 1 : null
          );

const circle = (x: number, y: number, r: number) =>
    `M${(x - r).toFixed(1)} ${y.toFixed(1)}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`;
