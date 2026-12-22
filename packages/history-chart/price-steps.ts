export interface PriceSample {
    readonly at: number;
    readonly cents: number | null;
}

export interface PriceStep {
    readonly start: number;
    readonly effective: number | null;
    readonly set: number | null;
}

export const priceSteps = (
    effective: readonly PriceSample[],
    list: readonly PriceSample[]
): PriceStep[] => {
    const times = [...new Set([...effective, ...list].map(sample => sample.at))].sort(
        (a, b) => a - b
    );
    const steps: PriceStep[] = [];
    let price: number | null = null;
    let listPrice: number | null = null;
    let priceIndex = 0;
    let listIndex = 0;
    for (const time of times) {
        for (; (effective[priceIndex]?.at ?? Infinity) <= time; priceIndex += 1) {
            price = effective[priceIndex]?.cents ?? null;
        }
        for (; (list[listIndex]?.at ?? Infinity) <= time; listIndex += 1) {
            listPrice = list[listIndex]?.cents ?? null;
        }
        const set = price === null ? null : Math.max(price, listPrice ?? price);
        const last = steps.at(-1);
        if (!last || last.effective !== price || last.set !== set) {
            steps.push({ effective: price, set, start: time });
        }
    }
    return steps;
};

export const priceAt = (steps: readonly PriceStep[], time: number): PriceStep | null => {
    let current: PriceStep | null = null;
    for (const step of steps) {
        if (step.start > time) {
            break;
        }
        current = step;
    }
    return current;
};
