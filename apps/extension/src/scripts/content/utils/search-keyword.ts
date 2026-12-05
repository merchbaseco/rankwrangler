const SEARCH_PATH = /^\/s(?:\/|$)/u;
const WHITESPACE = /\s+/gu;
const TRAILING_COMMAS = /(?:[,，]\s*)+$/u;

export const readAmazonSearchKeyword = (pageUrl: string): string | null => {
	const url = new URL(pageUrl);
	if (url.hostname !== "amazon.com" && !url.hostname.endsWith(".amazon.com")) {
		return null;
	}
	if (!SEARCH_PATH.test(url.pathname) && url.pathname !== "/gp/search") {
		return null;
	}
	const term = url.searchParams
		.get("k")
		?.trim()
		.replace(WHITESPACE, " ")
		.replace(TRAILING_COMMAS, "")
		.trimEnd();
	return term && term.length <= 200 ? term : null;
};
