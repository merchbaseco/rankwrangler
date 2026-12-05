import type {
	ProductHistory,
	ProductHistoryDay,
	ProductHistoryResponse,
} from "@/scripts/types/product-history";

/** Preview ASINs that answer with an edge state instead of a full history. */
export const PREVIEW_HISTORY_ASINS = {
	empty: "B0PREVEMPTY",
	error: "B0PREVERROR",
	loading: "B0PREVSLOW1",
	young: "B0PREVYOUNG",
} as const;

const DAY_MS = 86_400_000;
const HISTORY_DAYS = 900;

/**
 * A realistic daily history for the preview: about two and a half years of a
 * Merch shirt's rank walking through every tier (a slow launch, a climb into
 * Hot, a holiday run into Elite, a fade), with a price that steps a few times
 * and lapses once. Seeded, so every load draws the same chart.
 */
export const mockProductHistoryResponse = async (
	asin: string,
	marketplaceId: string
): Promise<ProductHistoryResponse> => {
	if (asin === PREVIEW_HISTORY_ASINS.error) {
		await delay(400);
		return {
			success: false,
			error:
				"Unable to reach RankWrangler. Check your connection and try again.",
		};
	}
	if (asin === PREVIEW_HISTORY_ASINS.loading) {
		await delay(24 * 60 * 60 * 1000);
	}
	await delay(250);
	return {
		success: true,
		data: mockHistory(asin, marketplaceId, historyDays(asin)),
	};
};

const mockHistory = (
	asin: string,
	marketplaceId: string,
	days: number
): ProductHistory => {
	const today = Date.UTC(
		new Date().getUTCFullYear(),
		new Date().getUTCMonth(),
		new Date().getUTCDate()
	);
	const start = today - (days - 1) * DAY_MS;
	const random = seeded(asin.length * 7919 + days);
	let log = Math.log(1_800_000);
	const salesRank: ProductHistoryDay[] = [];
	const price: ProductHistoryDay[] = [];
	for (let index = 0; index < days; index += 1) {
		const progress = index / Math.max(1, days - 1);
		log +=
			(Math.log(rankTarget(progress)) - log) * 0.06 + (random() - 0.5) * 0.3;
		const day = new Date(start + index * DAY_MS).toISOString().slice(0, 10);
		salesRank.push([day, Math.round(Math.exp(log))]);
		price.push([day, priceAt(progress)]);
	}
	return {
		marketplaceId,
		asin,
		categoryName: days > 0 ? "Clothing, Shoes & Jewelry" : null,
		salesRank,
		price: days > 0 ? { currencyCode: "USD", days: price } : null,
	};
};

const historyDays = (asin: string) => {
	if (asin === PREVIEW_HISTORY_ASINS.empty) {
		return 0;
	}
	return asin === PREVIEW_HISTORY_ASINS.young ? 20 : HISTORY_DAYS;
};

/** Where the rank is heading at each point of the history, 0 (oldest) to 1 (today). */
const rankTarget = (progress: number) => {
	if (progress < 0.18) {
		return 2_400_000;
	}
	if (progress < 0.35) {
		return 420_000;
	}
	if (progress < 0.55) {
		return 70_000;
	}
	if (progress < 0.66) {
		return 14_000;
	}
	if (progress < 0.82) {
		return 160_000;
	}
	return 48_000;
};

/** The new price in cents: launch, a raise, a lapse with no offer, then a promotion. */
const priceAt = (progress: number) => {
	if (progress < 0.3) {
		return 1999;
	}
	if (progress < 0.6) {
		return 2199;
	}
	if (progress < 0.63) {
		return null;
	}
	if (progress < 0.85) {
		return 2299;
	}
	return 1899;
};

const seeded = (seed: number) => {
	let state = seed % 2_147_483_647 || 1;
	return () => {
		state = (state * 16_807) % 2_147_483_647;
		return state / 2_147_483_647;
	};
};

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
