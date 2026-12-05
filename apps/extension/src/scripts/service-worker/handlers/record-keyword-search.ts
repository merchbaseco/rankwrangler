import {
	createRankWranglerClient,
	DEFAULT_API_BASE_URL,
} from "@rankwrangler/http-client";
import { getExtensionToken } from "../extension-auth";

const RECORDED_KEY = "recordedKeywordSearches";
/** Each term is reported once per browser session; result pages 2, 3… repeat the same term. */
const recordedThisWorker = new Set<string>();

export const handleRecordKeywordSearch = async (term: string) => {
	const key = term.toLowerCase();
	if (await wasRecorded(key)) {
		return { success: true, skipped: true };
	}
	const token = await getExtensionToken();
	if (!token) {
		return { success: false };
	}
	const client = createRankWranglerClient({
		baseUrl: DEFAULT_API_BASE_URL,
		apiKey: token,
	});
	await client.product.search.query({ term, limit: 1 });
	await markRecorded(key);
	return { success: true };
};

const sessionStorage = () => globalThis.chrome?.storage?.session;

const wasRecorded = async (key: string) => {
	if (recordedThisWorker.has(key)) {
		return true;
	}
	const stored = await sessionStorage()
		?.get(RECORDED_KEY)
		.catch(() => null);
	const terms: unknown = stored?.[RECORDED_KEY];
	return Array.isArray(terms) && terms.includes(key);
};

const markRecorded = async (key: string) => {
	recordedThisWorker.add(key);
	await sessionStorage()
		?.set({ [RECORDED_KEY]: [...recordedThisWorker].slice(-500) })
		.catch(() => undefined);
};
