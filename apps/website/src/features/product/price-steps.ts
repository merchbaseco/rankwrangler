/** One stored price sample: minor units, or null where Keepa saw no value. */
export interface PriceSample {
    readonly at: number;
    readonly cents: number | null;
}

/**
 * The listing's price from `start` until the next step: what a buyer pays
 * (`effective`, the new price) and what the listing is set at (`set`, the list
 * price Amazon strikes through). `set` above `effective` is a sale; both are
 * null while there is no offer.
 */
export interface PriceStep {
    readonly start: number;
    readonly effective: number | null;
    readonly set: number | null;
}

/**
 * Merges the new-price and list-price series (each oldest first) into price
 * steps, one per change. Amazon shows a list price only on a discount, so a
 * missing list price, or one at or under the price, means the listing sells
 * at its set price.
 */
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

/** The step in force at `time`, or null before the first. */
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
