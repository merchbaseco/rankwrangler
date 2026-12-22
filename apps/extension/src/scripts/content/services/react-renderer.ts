import { QueryClientProvider } from "@tanstack/react-query";
import { createElement, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { log } from "../../../utils/logger";
import { queryClient } from "./query-client";

class ReactRenderer {
	private readonly roots = new Map<HTMLElement | ShadowRoot, Root>();
	private readonly observer: MutationObserver;

	constructor() {
		this.observer = new MutationObserver((mutations) => {
			if (mutations.some((mutation) => mutation.removedNodes.length > 0)) {
				this.unmountDetachedRoots();
			}
		});
		this.observer.observe(document.body, {
			childList: true,
			subtree: true,
		});
	}

	rootCount(): number {
		return this.roots.size;
	}

	private unmountDetachedRoots(): void {
		for (const [container, root] of this.roots) {
			const host = container instanceof ShadowRoot ? container.host : container;
			if (!host.isConnected) {
				log.debug("Auto-unmounting React root whose host was removed");
				root.unmount();
				this.roots.delete(container);
			}
		}
	}

	render(component: ReactElement, container: HTMLElement | ShadowRoot): void {
		let root = this.roots.get(container);
		if (!root) {
			root = createRoot(container);
			this.roots.set(container, root);
		}

		root.render(
			createElement(QueryClientProvider, { client: queryClient }, component)
		);
	}

	createContainer(className?: string): HTMLElement {
		const container = document.createElement("div");
		if (className) {
			container.className = className;
		}
		return container;
	}

	forceCleanupBySelector(selector: string): void {
		const elements = document.querySelectorAll<HTMLElement>(selector);

		for (const element of elements) {
			const root = this.roots.get(element);
			if (root) {
				log.debug("Force unmounting React root from element");
				root.unmount();
				this.roots.delete(element);
			}

			if (element.shadowRoot) {
				const shadowRoot = this.roots.get(element.shadowRoot);
				if (shadowRoot) {
					log.debug("Force unmounting React root from shadow root");
					shadowRoot.unmount();
					this.roots.delete(element.shadowRoot);
				}
			}
		}
	}
}

export const reactRenderer = new ReactRenderer();
