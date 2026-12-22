export const trendOf = (move: number) => {
    if (move > 0) {
        return 'up' as const;
    }
    return move < 0 ? ('down' as const) : ('neutral' as const);
};
