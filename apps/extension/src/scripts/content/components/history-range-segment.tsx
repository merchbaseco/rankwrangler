import {
	type HistoryRange,
	historyRangeLabels,
	historyRanges,
} from "@rankwrangler/history-chart/rank-history-axis";

/**
 * The chart's 30d/90d/1y/All windows as a small segmented control, drawn like
 * the website's HeroUI `Segment` (a sunken well, the chosen window raised).
 */
export const HistoryRangeSegment = ({
	onChange,
	value,
}: {
	onChange: (range: HistoryRange) => void;
	value: HistoryRange;
}) => (
	<fieldset className="m-0 inline-flex min-w-0 shrink-0 rounded-[7px] border-0 bg-rw-well p-0.5">
		<legend className="sr-only">History range</legend>
		{historyRanges.map((range) => {
			const selected = range === value;
			return (
				<button
					aria-pressed={selected}
					className={`h-6 min-w-8 cursor-default rounded-[5px] px-2 font-medium text-[12px] leading-none transition-colors ${
						selected
							? "bg-rw-raised text-rw-ink shadow-[0_0_0_1px_var(--rw-border),0_1px_2px_rgba(30,28,24,0.06)]"
							: "text-rw-muted hover:text-rw-ink"
					}`}
					key={range}
					onClick={() => onChange(range)}
					type="button"
				>
					{historyRangeLabels[range]}
				</button>
			);
		})}
	</fieldset>
);
