import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { browser } from "webextension-polyfill-ts";
import { log } from "../../utils/logger";
import App from "./app";
import { adoptExtensionStyles } from "./services/shadow-styles";

console.log("RankWrangler content script loading...");

// WARNING: this is an old copy on amazon.com; the live cache of the same name is in the service worker
indexedDB.deleteDatabase("RankWranglerDB");

const isProduction: boolean = process.env.NODE_ENV === "production";
const ROOT_ID = "rankwrangler-content-root";

const injectReact = (rootId: string): void => {
	try {
		const container = document.createElement("div");
		document.body.appendChild(container);

		if (container) {
			container.id = rootId;
			container.style.position = "inherit";
			container.style.zIndex = "2147483666";
		}

		if (isProduction) {
			log.ready("Content script loaded (production)");
			adoptExtensionStyles(container.attachShadow({ mode: "open" }));
		} else {
			log.ready("Content script loaded (development)");
		}

		const target: ShadowRoot | HTMLElement = isProduction
			? container.shadowRoot
			: container;

		const root = createRoot(target);

		root.render(
			<StrictMode>
				<App />
			</StrictMode>
		);
	} catch (error: unknown) {
		log.error("Failed to inject React:", { error });
	}
};

console.log("Registering runtime message listener");
browser.runtime.onMessage.addListener(
	(
		message: { type: string; cacheSize?: number; queueCount?: number },
		_sender: any
	) => {
		if (message.type === "ping") {
			return Promise.resolve({ alive: true });
		}

		return undefined;
	}
);

injectReact(ROOT_ID);
