import { type MouseEvent, type ReactNode, useCallback, useState } from "react";
import { createPortal } from "react-dom";
import { GlobalProductHistoryPopover } from "@/scripts/content/components/global-product-history-popover";
import { ProductHistorySection } from "@/scripts/content/components/product-history-section";
import { dispatchProductHistoryPopoverToggle } from "@/scripts/content/services/product-history-popover-events";
import styles from "@/styles/index.css?inline";
import { PREVIEW_HISTORY_ASINS } from "./mock-product-history";

const MARKETPLACE_ID = "ATVPDKIKX0DER";

const STATES = [
	{ asin: "B0D2YQ9ABC", label: "Full history" },
	{ asin: PREVIEW_HISTORY_ASINS.young, label: "Three weeks" },
	{ asin: PREVIEW_HISTORY_ASINS.empty, label: "Empty" },
	{ asin: PREVIEW_HISTORY_ASINS.error, label: "Error" },
	{ asin: PREVIEW_HISTORY_ASINS.loading, label: "Loading" },
] as const;

export const HistoryPreview = () => {
	const openFor = (asin: string) => (event: MouseEvent<HTMLButtonElement>) => {
		const rect = event.currentTarget.getBoundingClientRect();
		dispatchProductHistoryPopoverToggle({
			productIdentifier: { asin, marketplaceId: MARKETPLACE_ID },
			triggerRect: {
				bottom: rect.bottom,
				left: rect.left,
				right: rect.right,
				top: rect.top,
			},
		});
	};

	return (
		<div className="space-y-3">
			<h2 className="font-semibold text-lg">Rank history</h2>
			<div className="flex flex-wrap gap-2 rounded-xl border border-border bg-white p-4 shadow-sm">
				<span className="mr-2 self-center font-semibold text-sm">
					Open popover
				</span>
				{STATES.map((state) => (
					<button
						className="rounded-md border border-border px-2.5 py-1 text-xs hover:bg-gray-50"
						data-preview-open={state.asin}
						key={state.asin}
						onClick={openFor(state.asin)}
						onMouseDown={(event) => event.stopPropagation()}
						type="button"
					>
						{state.label}
					</button>
				))}
			</div>
			<ShadowHost>
				<GlobalProductHistoryPopover />
				<div className="flex flex-col gap-4">
					{STATES.map((state) => (
						<div
							className="overflow-hidden rounded-[10px] shadow-rw-overlay"
							data-preview-state={state.asin}
							key={state.asin}
						>
							<ProductHistorySection
								enabled={true}
								productIdentifier={{
									asin: state.asin,
									marketplaceId: MARKETPLACE_ID,
								}}
							/>
						</div>
					))}
				</div>
			</ShadowHost>
		</div>
	);
};

const ShadowHost = ({ children }: { children: ReactNode }) => {
	const [root, setRoot] = useState<ShadowRoot | null>(null);
	const attach = useCallback((host: HTMLDivElement | null) => {
		if (host) {
			setRoot(host.shadowRoot ?? host.attachShadow({ mode: "open" }));
		}
	}, []);
	return (
		<div ref={attach}>
			{root
				? createPortal(
						<>
							<style>{styles.toString()}</style>
							{children}
						</>,
						root
					)
				: null}
		</div>
	);
};
