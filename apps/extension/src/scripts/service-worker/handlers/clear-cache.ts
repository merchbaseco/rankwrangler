import { browser } from "webextension-polyfill-ts";
import { log } from "../../../utils/logger";
import type {
	CacheClearedNotification,
	ClearCacheMessage,
	ClearCacheResponse,
} from "../../content/types";
import { clearCachedHistories } from "../history-cache";
import { clearStoredProducts, countStoredProducts } from "../product-store";
import { products } from "../products";

export async function handleClearCache(
	_message: ClearCacheMessage
): Promise<ClearCacheResponse> {
	try {
		await Promise.all([clearStoredProducts(), clearCachedHistories()]);
		const cacheSize = await countStoredProducts();
		const queueCount = products.inFlightCount();

		await notifyTabsCacheCleared({
			type: "cacheCleared",
			cacheSize,
			queueCount,
		});

		log.success("Extension cache cleared");

		return { success: true, cacheSize, queueCount };
	} catch (error: unknown) {
		log.error("Failed to clear extension cache:", { error });
		return {
			success: false,
			error:
				error instanceof Error
					? error.message
					: "Failed to clear extension cache",
		};
	}
}

async function notifyTabsCacheCleared(
	message: CacheClearedNotification
): Promise<void> {
	try {
		const tabs = await browser.tabs.query({});

		await Promise.all(
			tabs
				.filter((tab) => tab.id !== undefined)
				.map(async (tab) => {
					try {
						if (tab.id === undefined) {
							return;
						}
						await browser.tabs.sendMessage(tab.id, message);
					} catch (error: unknown) {
						log.debug("Unable to notify tab about cleared cache", {
							tabId: tab.id,
							error,
						});
					}
				})
		);
	} catch (error) {
		log.warn("Failed to broadcast cache cleared notification", { error });
	}
}
