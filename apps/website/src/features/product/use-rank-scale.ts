import { useState } from 'react';
import { isRankScale, type RankScale } from './rank-history-axis';

const storageKey = 'rw-rank-scale';

/**
 * The rank chart's axis scale, one per-browser preference: it holds from one
 * product to the next and across visits. Linear until someone picks log.
 */
export const useRankScale = () => {
    const [scale, setScaleState] = useState<RankScale>(readScale);
    const setScale = (next: RankScale) => {
        setScaleState(next);
        writeScale(next);
    };
    return { scale, setScale };
};

const readScale = (): RankScale => {
    try {
        const stored = window.localStorage.getItem(storageKey);
        return isRankScale(stored) ? stored : 'linear';
    } catch {
        return 'linear';
    }
};

const writeScale = (scale: RankScale) => {
    try {
        window.localStorage.setItem(storageKey, scale);
    } catch {
        // Storage can be unavailable (private mode); the choice still holds for the session.
    }
};
