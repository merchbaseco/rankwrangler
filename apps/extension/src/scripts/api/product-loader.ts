import { browser } from "webextension-polyfill-ts";
import log from "@/utils/logger";
import {
	finishProductRequestTrace,
	startProductRequestTrace,
} from "../content/debug/debug-snapshot";
import type { ProductIdentifier } from "../types/product";
import {
	type FetchProductsMessage,
	type FetchProductsResponse,
	type ProductResult,
	productKey,
} from "../types/product-messages";

/** Badges that become visible together share one service-worker round trip. */
const BATCH_WINDOW_MS = 16;

interface Waiter {
	identity: ProductIdentifier;
	resolve: (result: ProductResult) => void;
}

let queue: Waiter[] = [];
let flushScheduled = false;

export const loadProduct = (
	identity: ProductIdentifier,
	{ force = false }: { force?: boolean } = {}
): Promise<ProductResult> => {
	if (force) {
		return send([identity], true).then(
			(results) => results[productKey(identity)] ?? noResponse()
		);
	}
	return new Promise((resolve) => {
		queue.push({ identity, resolve });
		if (!flushScheduled) {
			flushScheduled = true;
			setTimeout(flush, BATCH_WINDOW_MS);
		}
	});
};

const flush = () => {
	const waiters = queue;
	queue = [];
	flushScheduled = false;
	send(
		waiters.map(({ identity }) => identity),
		false
	).then((results) => {
		for (const { identity, resolve } of waiters) {
			resolve(results[productKey(identity)] ?? noResponse());
		}
	});
};

const send = async (
	identities: ProductIdentifier[],
	force: boolean
): Promise<Record<string, ProductResult>> => {
	const traces = identities.map(startProductRequestTrace);
	const message: FetchProductsMessage = {
		type: "fetchProducts",
		products: identities,
		force,
	};
	try {
		const response = (await browser.runtime.sendMessage(message)) as
			| FetchProductsResponse
			| undefined;
		const results = response?.results ?? {};
		traces.forEach((trace, index) => {
			const result = results[productKey(identities[index])];
			finishProductRequestTrace(trace, {
				status: traceStatus(result),
				response: result,
				errorMessage:
					result && "message" in result ? result.message : undefined,
			});
		});
		return results;
	} catch (error) {
		log.error("Product request to the service worker failed", { error });
		for (const trace of traces) {
			finishProductRequestTrace(trace, {
				status: "no_response",
				errorMessage: "No response from service worker.",
			});
		}
		return {};
	}
};

const traceStatus = (result: ProductResult | undefined) => {
	if (!result) {
		return "no_response" as const;
	}
	return result.ok ? ("success" as const) : ("error" as const);
};

const noResponse = (): ProductResult => ({
	ok: false,
	reason: "unavailable",
	retryable: true,
	message: "RankWrangler did not respond.",
});
