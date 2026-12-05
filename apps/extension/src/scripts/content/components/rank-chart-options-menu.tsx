import {
	rankScaleLabels,
	rankScales,
} from "@rankwrangler/history-chart/rank-history-axis";
import { Check, SlidersHorizontal } from "lucide-react";
import { type ReactNode, useEffect, useRef, useState } from "react";
import type { RankChartOptions } from "../hooks/use-rank-chart-options";

/**
 * The rank chart's options behind one icon button, as on the website: the
 * rank axis scale (tier bands or fit to data) and whether price shows.
 */
export const RankChartOptionsMenu = ({
	onChange,
	options,
}: {
	onChange: (options: RankChartOptions) => void;
	options: RankChartOptions;
}) => {
	const [isOpen, setIsOpen] = useState(false);
	const rootRef = useRef<HTMLDivElement>(null);

	useEffect(() => {
		if (!isOpen) {
			return;
		}
		const handlePointerDown = (event: MouseEvent) => {
			if (rootRef.current && !event.composedPath().includes(rootRef.current)) {
				setIsOpen(false);
			}
		};
		window.addEventListener("mousedown", handlePointerDown);
		return () => window.removeEventListener("mousedown", handlePointerDown);
	}, [isOpen]);

	return (
		<div className="relative shrink-0" ref={rootRef}>
			<button
				aria-expanded={isOpen}
				aria-label="Chart options"
				className="flex size-7 cursor-default items-center justify-center rounded-[7px] text-rw-muted transition-colors hover:bg-rw-control hover:text-rw-ink"
				onClick={() => setIsOpen((open) => !open)}
				title="Chart options"
				type="button"
			>
				<SlidersHorizontal className="size-[15px]" strokeWidth={1.75} />
			</button>
			{isOpen ? (
				<div className="absolute top-full right-0 z-20 mt-1 w-44 rounded-[9px] bg-rw-raised p-1 shadow-rw-overlay">
					<MenuHeader>Rank axis</MenuHeader>
					{rankScales.map((scale) => (
						<MenuItem
							checked={options.scale === scale}
							key={scale}
							onSelect={() => onChange({ ...options, scale })}
						>
							{rankScaleLabels[scale]}
						</MenuItem>
					))}
					<div className="mx-1 my-1 h-px bg-rw-separator" />
					<MenuHeader>Show</MenuHeader>
					<MenuItem
						checked={options.price}
						onSelect={() => onChange({ ...options, price: !options.price })}
					>
						Price
					</MenuItem>
				</div>
			) : null}
		</div>
	);
};

const MenuHeader = ({ children }: { children: ReactNode }) => (
	<div className="px-2 pt-1 pb-0.5 font-medium text-[11px] text-rw-muted">
		{children}
	</div>
);

const MenuItem = ({
	checked,
	children,
	onSelect,
}: {
	checked: boolean;
	children: ReactNode;
	onSelect: () => void;
}) => (
	<button
		aria-pressed={checked}
		className="flex h-7 w-full cursor-default items-center gap-2 rounded-[6px] px-2 text-left text-[13px] text-rw-ink hover:bg-rw-well"
		onClick={onSelect}
		type="button"
	>
		<Check
			className={`size-3.5 ${checked ? "text-rw-ink" : "invisible"}`}
			strokeWidth={2}
		/>
		{children}
	</button>
);
