import { log } from "../../utils/logger";
import { pruneCachedHistories } from "./history-cache";
import { fetchProductBatch } from "./product-batch-fetch";
import { createProductResolver } from "./product-resolver";
import {
	FRESH_MS,
	pruneStoredProducts,
	readStoredProducts,
	SERVE_STALE_MS,
} from "./product-store";

export const products = createProductResolver({
	read: readStoredProducts,
	fetchBatch: fetchProductBatch,
	freshMs: FRESH_MS,
	serveStaleMs: SERVE_STALE_MS,
	onBackgroundError: (error) =>
		log.warn("Background Product refresh failed", { error }),
});

pruneStoredProducts().catch((error: unknown) =>
	log.warn("Failed to prune cached Products", { error })
);

pruneCachedHistories().catch((error: unknown) =>
	log.warn("Failed to prune cached histories", { error })
);
