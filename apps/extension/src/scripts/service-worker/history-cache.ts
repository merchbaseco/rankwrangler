import { log } from "../../utils/logger";
import { db } from "../db/index";
import type { ProductIdentifier } from "../types/product";
import type { ProductHistoryResponse } from "../types/product-history";
import { productKey } from "../types/product-messages";

/** History moves daily at most, so a chart reopened within this window costs nothing. */
const HISTORY_FRESH_MS = 6 * 60 * 60 * 1000;
const HISTORY_RETAIN_MS = 14 * 24 * 60 * 60 * 1000;
const inFlight = new Map<string, Promise<ProductHistoryResponse>>();

/**
 * Serves a Product's history from the service worker's cache, joins a request already running for
 * it, or fetches it once. A failed fetch falls back to an older cached copy.
 */
export const readHistoryCached = async (
	identity: ProductIdentifier,
	fetchHistory: () => Promise<ProductHistoryResponse>
): Promise<ProductHistoryResponse> => {
	const key = productKey(identity);
	const stored = await db.histories
		.get([identity.asin, identity.marketplaceId])
		.catch(() => undefined);
	const age = stored ? Date.now() - stored.fetchedAt : Number.POSITIVE_INFINITY;
	if (stored && age < HISTORY_FRESH_MS) {
		return { success: true, data: stored.history };
	}

	let pending = inFlight.get(key);
	if (!pending) {
		pending = fetchHistory()
			.then(async (response) => {
				if (response.success) {
					await db.histories
						.put({ ...identity, history: response.data, fetchedAt: Date.now() })
						.catch((error: unknown) =>
							log.warn("Failed to cache history", { error })
						);
				}
				return response;
			})
			.finally(() => inFlight.delete(key));
		inFlight.set(key, pending);
	}
	const response = await pending;
	return !response.success && stored && age < HISTORY_RETAIN_MS
		? { success: true, data: stored.history }
		: response;
};

export const clearCachedHistories = (): Promise<void> => db.histories.clear();

export const pruneCachedHistories = async (): Promise<void> => {
	await db.histories
		.where("fetchedAt")
		.below(Date.now() - HISTORY_RETAIN_MS)
		.delete();
};
