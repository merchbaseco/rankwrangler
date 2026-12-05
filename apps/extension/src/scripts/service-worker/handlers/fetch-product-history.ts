import { z } from "zod";
import type { FetchProductHistoryMessage } from "@/scripts/content/types";
import type {
	ProductHistoryDay,
	ProductHistoryResponse,
} from "@/scripts/types/product-history";
import { log } from "../../../utils/logger";
import { readHistoryCached } from "../history-cache";
import { McpToolError } from "../mcp-client";
import { rankWranglerMcp } from "../rankwrangler-mcp";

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

const fetchProductHistory = async (
	message: FetchProductHistoryMessage
): Promise<ProductHistoryResponse> => {
	try {
		const response = historySchema.parse(
			await rankWranglerMcp.callTool("rankwrangler_product", {
				operation: "history",
				asin: message.asin,
				marketplaceId: message.marketplaceId,
				bucket: "day",
				days: HISTORY_DAYS,
				metrics: ["salesRank", "price"],
			})
		);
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
		const code =
			error instanceof McpToolError ? error.code : "INVALID_RESPONSE";
		log.error("ProductHistory fetch failed", { asin: message.asin, code });
		return { success: false, error: errorMessage(code) };
	}
};

const historyPoints = z.array(
	z
		.tuple([z.string(), z.number().nullable()])
		.transform(([day, value]): ProductHistoryDay => [day, value])
);

const historySchema = z.object({
	marketplaceId: z.string(),
	asin: z.string(),
	series: z.object({
		salesRank: z
			.object({
				category: z.object({ name: z.string().nullable() }).nullable(),
				points: historyPoints,
			})
			.optional(),
		price: z
			.object({ currencyCode: z.string(), points: historyPoints })
			.optional(),
	}),
});

const errorMessage = (code: string) => {
	switch (code) {
		case "SIGNED_OUT":
			return "Sign in to your Merchbase account to use RankWrangler.";
		case "UNAUTHORIZED":
		case "FORBIDDEN":
			return "Your Merchbase session is not authorized for RankWrangler.";
		case "RATE_LIMITED":
			return "Daily RankWrangler usage limit exceeded. Try again after reset.";
		default:
			return "Unable to reach RankWrangler. Check your connection and try again.";
	}
};
