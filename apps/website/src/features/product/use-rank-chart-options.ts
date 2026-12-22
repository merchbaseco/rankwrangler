import { useState } from 'react';
import { isRankScale, type RankScale } from '@rankwrangler/history-chart/rank-history-axis';

export interface RankChartOptions {
    readonly scale: RankScale;
    readonly price: boolean;
}

const storageKey = 'rw-rank-chart-options';
const defaults: RankChartOptions = { price: true, scale: 'tiers' };

export const useRankChartOptions = () => {
    const [options, setOptionsState] = useState<RankChartOptions>(readOptions);
    const setOptions = (next: RankChartOptions) => {
        setOptionsState(next);
        writeOptions(next);
    };
    return { options, setOptions };
};

const readOptions = (): RankChartOptions => {
    try {
        const stored: unknown = JSON.parse(window.localStorage.getItem(storageKey) ?? 'null');
        if (typeof stored !== 'object' || stored === null) {
            return defaults;
        }
        const { price, scale } = stored as Record<string, unknown>;
        return {
            price: typeof price === 'boolean' ? price : defaults.price,
            scale: isRankScale(scale) ? scale : defaults.scale,
        };
    } catch {
        return defaults;
    }
};

const writeOptions = (options: RankChartOptions) => {
    try {
        window.localStorage.setItem(storageKey, JSON.stringify(options));
    } catch {
    }
};
