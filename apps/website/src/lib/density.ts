export type Density = 'comfortable' | 'compact';

const storageKey = 'rw-density';

export const readDensity = (): Density => {
    try {
        return window.localStorage.getItem(storageKey) === 'compact' ? 'compact' : 'comfortable';
    } catch {
        return 'comfortable';
    }
};

export const writeDensity = (density: Density) => {
    try {
        window.localStorage.setItem(storageKey, density);
    } catch {
    }
};

export const applyDensity = (density: Density) => {
    document.documentElement.dataset.density = density;
};

export const isDensity = (value: unknown): value is Density =>
    value === 'comfortable' || value === 'compact';
