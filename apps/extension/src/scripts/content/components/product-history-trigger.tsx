import { LineChart } from "lucide-react";
import type {
	MouseEvent as ReactMouseEvent,
	PointerEvent as ReactPointerEvent,
} from "react";
import type { ProductIdentifier } from "@/scripts/types/product";
import { dispatchProductHistoryPopoverToggle } from "../services/product-history-popover-events";

export const ProductHistoryTrigger = ({
	productIdentifier,
}: {
	productIdentifier: ProductIdentifier;
}) => {
	const handleToggle = (event: ReactMouseEvent<HTMLButtonElement>) => {
		event.preventDefault();
		event.stopPropagation();
		const rect = event.currentTarget.getBoundingClientRect();
		dispatchProductHistoryPopoverToggle({
			productIdentifier,
			triggerRect: {
				bottom: rect.bottom,
				left: rect.left,
				right: rect.right,
				top: rect.top,
			},
		});
	};
	// WARNING: Amazon's result card links the whole tile; swallow every press or clicking the button follows it
	const swallow = (
		event:
			| ReactMouseEvent<HTMLButtonElement>
			| ReactPointerEvent<HTMLButtonElement>
	) => {
		event.preventDefault();
		event.stopPropagation();
	};

	return (
		<button
			aria-label="Show graph"
			className="cursor-pointer rounded bg-transparent px-1 py-0.5 text-gray-500 transition-all duration-200 hover:bg-gray-200 hover:text-gray-800"
			onClick={handleToggle}
			onMouseDown={swallow}
			onPointerDown={swallow}
			title="Show graph"
			type="button"
		>
			<LineChart className="h-3.5 w-3.5" />
		</button>
	);
};
