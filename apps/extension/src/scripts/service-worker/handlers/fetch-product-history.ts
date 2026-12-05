import {
	createRankWranglerClient,
	DEFAULT_API_BASE_URL,
} from "@rankwrangler/http-client";
import type { FetchProductHistoryMessage } from "@/scripts/content/types";
import type {
	ProductHistoryDay,
	ProductHistoryResponse,
} from "@/scripts/types/product-history";
import { log } from "../../../utils/logger";
import { getExtensionToken } from "../extension-auth";
import { readHistoryCached } from "../history-cache";

/**
 * Everything stored, as far back as the public history reaches (its `days`
 * ceiling), one reading per day. One request serves every chart window, so
 * switching 30d/90d/1y/All spends no credit and draws at once.
 */
const HISTORY_DAYS = 3650;

export const handleFetchProductHistory = (
	message: FetchProductHistoryMessage
): Promise<ProductHistoryResponse> =>
	readHistoryCached(
		{ asin: message.asin, marketplaceId: message.marketplaceId },
		() => fetchProductHistory(message)
	);

async function fetchProductHistory(
	message: FetchProductHistoryMessage
): Promise<ProductHistoryResponse> {
	try {
		const sessionToken = await getExtensionToken();

		if (!sessionToken) {
			log.warn(
				"Attempting to fetch product history without an active Merchbase sign-in",
				{
					asin: message.asin,
				}
			);
			return {
				success: false,
				error: "Sign in to your Merchbase account to use RankWrangler.",
			};
		}

		const apiClient = createRankWranglerClient({
			baseUrl: DEFAULT_API_BASE_URL,
			headers: { Authorization: `Bearer ${sessionToken}` },
		});

		const response = (await apiClient.product.history.mutate({
			asin: message.asin,
			marketplaceId: message.marketplaceId,
			bucket: "day",
			days: HISTORY_DAYS,
			metrics: ["salesRank", "price"],
		})) as PublicProductHistoryResponse;
		const { price, salesRank } = response.series;

		return {
			success: true,
			data: {
				marketplaceId: response.marketplaceId,
				asin: response.asin,
				categoryName: salesRank?.category?.name ?? null,
				salesRank: salesRank?.points ?? [],
				price:
					price && price.points.length > 0
						? { currencyCode: price.currencyCode, days: price.points }
						: null,
			},
		};
	} catch (error) {
		const errorCode = resolveTrpcErrorCode(error);
		log.error("ProductHistory fetch failed", {
			asin: message.asin,
			errorCode: errorCode ?? "UNKNOWN",
		});
		if (errorCode === "UNAUTHORIZED") {
			return {
				success: false,
				error: "Your Merchbase session is not authorized for RankWrangler.",
			};
		}

		if (errorCode === "TOO_MANY_REQUESTS") {
			return {
				success: false,
				error:
					"Daily RankWrangler usage limit exceeded. Try again after reset.",
			};
		}

		return {
			success: false,
			error:
				"Unable to reach RankWrangler. Check your connection and try again.",
		};
	}
}

interface PublicProductHistoryResponse {
	marketplaceId: string;
	asin: string;
	series: {
		salesRank?: {
			category: { id: number; name: string | null } | null;
			points: ProductHistoryDay[];
		};
		price?: {
			currencyCode: string;
			points: ProductHistoryDay[];
		};
	};
}

const resolveTrpcErrorCode = (error: unknown): string | null => {
	if (!error || typeof error !== "object") {
		return null;
	}

	if ("data" in error) {
		const data = (error as { data?: { code?: string } }).data;
		if (data?.code) {
			return data.code;
		}
	}

	return null;
};
