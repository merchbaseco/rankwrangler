/* oxlint-disable zknicker/no-wall-clock-in-tests, landmines/no-elapsed-time-bound -- checks that preview data ends near today, not how long it took */
import { describe, expect, test } from "bun:test";
import { browser } from "../src/scripts/preview/mock-webextension-polyfill";

describe("extension preview runtime", () => {
	test("returns Product history for the preview detail surface", async () => {
		const response = await browser.runtime.sendMessage({
			type: "fetchProductHistory",
			asin: "B0D2YQ9ABC",
			marketplaceId: "ATVPDKIKX0DER",
		});

		expect(response).toMatchObject({
			success: true,
			data: {
				asin: "B0D2YQ9ABC",
				marketplaceId: "ATVPDKIKX0DER",
				categoryName: "Clothing, Shoes & Jewelry",
			},
		});
		const days = response.data.salesRank as [string, number | null][];
		expect(days.length).toBeGreaterThan(30);
		expect(Date.now() - Date.parse(days.at(-1)?.[0] ?? "")).toBeLessThan(
			2 * 24 * 60 * 60 * 1000
		);
		expect(response.data.price?.currencyCode).toBe("USD");
	});
});
