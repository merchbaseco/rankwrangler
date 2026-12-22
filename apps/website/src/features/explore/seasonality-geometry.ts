export interface SeasonWeek {
    readonly start: string;
    readonly sales: number | null;
    readonly designs: number;
}

export interface Season {
    readonly sampled: number;
    readonly weeks: readonly SeasonWeek[];
}

export interface SeasonGeometry {
    readonly plot: {
        readonly left: number;
        readonly right: number;
        readonly top: number;
        readonly bottom: number;
    };
    readonly line: string;
    readonly area: string;
    readonly points: readonly { readonly x: number; readonly y: number | null }[];
    readonly strength: readonly (number | null)[];
    readonly xTicks: readonly { readonly x: number; readonly label: string }[];
}

export const seasonGeometry = (
    season: Season,
    { height, width }: { height: number; width: number }
): SeasonGeometry => {
    const plot = { left: 2, right: width - 2, top: 4, bottom: height - 18 };
    const count = Math.max(season.weeks.length, 1);
    const x = (week: number) => plot.left + ((week + 0.5) / count) * (plot.right - plot.left);
    const y = (value: number) => plot.bottom - (value / 100) * (plot.bottom - plot.top);
    const strength = seasonStrength(season.weeks);
    const points = strength.map((value, week) => ({
        x: x(week),
        y: value === null ? null : y(value),
    }));
    return {
        plot,
        line: segments(points)
            .map(run => run.map((point, index) => `${index ? 'L' : 'M'}${point.x},${point.y}`).join(''))
            .join(''),
        area: segments(points)
            .filter(run => run.length > 1)
            .map(run => {
                const top = run
                    .map((point, index) => `${index ? 'L' : 'M'}${point.x},${point.y}`)
                    .join('');
                return `${top}L${run.at(-1)?.x},${plot.bottom}L${run[0]?.x},${plot.bottom}Z`;
            })
            .join(''),
        points,
        strength,
        xTicks: monthTicks(season.weeks).map(tick => ({ x: x(tick.week), label: tick.label })),
    };
};

// WARNING: divide by designs: the sample is today's designs, so a weekly sum reads catalog growth as demand.
export const perDesign = (week: SeasonWeek | undefined) =>
    week && week.sales !== null && week.designs > 0 ? week.sales / week.designs : null;

export const seasonStrength = (weeks: readonly SeasonWeek[]) => {
    const raw = weeks.map(perDesign);
    const peak = Math.max(0, ...raw.map(value => value ?? 0));
    return raw.map((value, week) => {
        if (value === null || peak <= 0) {
            return null;
        }
        const window = [raw[week - 1], value, raw[week + 1]].filter(
            (neighbour): neighbour is number => neighbour !== null && neighbour !== undefined
        );
        return (window.reduce((sum, entry) => sum + entry, 0) / window.length / peak) * 100;
    });
};

export const seasonPeakWeek = (season: Season) => {
    let best: SeasonWeek | null = null;
    for (const week of season.weeks) {
        if ((perDesign(week) ?? 0) > (perDesign(best ?? undefined) ?? 0)) {
            best = week;
        }
    }
    return best;
};

export const seasonWeekAt = (pointerX: number, geometry: SeasonGeometry) => {
    const { left, right } = geometry.plot;
    const count = geometry.points.length;
    return Math.min(count - 1, Math.max(0, Math.floor(((pointerX - left) / (right - left)) * count)));
};

export const seasonWeekLabel = (start: string, withYear = false) =>
    new Intl.DateTimeFormat('en-US', {
        day: 'numeric',
        month: 'short',
        timeZone: 'UTC',
        year: withYear ? 'numeric' : undefined,
    }).format(new Date(`${start}T00:00:00Z`));

const monthTicks = (weeks: readonly SeasonWeek[]) => {
    const ticks: { week: number; label: string }[] = [];
    weeks.forEach((week, index) => {
        const month = week.start.slice(0, 7);
        if (index > 0 && month !== weeks[index - 1]?.start.slice(0, 7)) {
            const date = new Date(`${week.start}T00:00:00Z`);
            ticks.push({
                week: index,
                label:
                    date.getUTCMonth() === 0
                        ? String(date.getUTCFullYear())
                        : monthFormat.format(date),
            });
        }
    });
    return ticks;
};

const monthFormat = new Intl.DateTimeFormat('en-US', { month: 'short', timeZone: 'UTC' });

const segments = (points: readonly { x: number; y: number | null }[]) => {
    const runs: { x: number; y: number }[][] = [[]];
    for (const point of points) {
        if (point.y === null) {
            runs.push([]);
        } else {
            runs.at(-1)?.push({ x: point.x, y: point.y });
        }
    }
    return runs.filter(run => run.length > 0);
};
