export const keepaDailyBudget = (refillRate: number) => {
    const background = refillRate * 1440 * 0.9;
    const keywords = background * 0.2;
    return { history: background - keywords, keywords };
};
