import { useState } from 'react';
import { isRankScale, type RankScale } from '@rankwrangler/history-chart/rank-history-axis';

/** What the rank chart draws: its axis scale and the overlays it shows. */
export interface RankChartOptions {
    readonly scale: RankScale;
    /** Price over the rank on its own axis: set price, paid price and sales. */
    readonly price: boolean;
}

const storageKey = 'rw-rank-chart-options';
const defaults: RankChartOptions = { price: true, scale: 'tiers' };

/**
 * The rank chart's options, one per-browser preference: they hold from one
 * product to the next and across visits.
 */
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
        // Storage can be unavailable (private mode); the choice still holds for the session.
    }
};
