export interface FetchProductHistoryMessage {
	type: "fetchProductHistory";
	asin: string;
	marketplaceId: string;
}

export interface GetAuthStateMessage {
	type: "getAuthState";
}

export interface OpenAccountMessage {
	type: "openAccount";
}

export interface ToggleDebugModeMessage {
	type: "toggleDebugMode";
	debugMode: boolean;
}

export interface ClearCacheMessage {
	type: "clearCache";
}

export interface CacheClearedNotification {
	type: "cacheCleared";
	cacheSize: number;
	queueCount: number;
}

export type BackgroundMessage =
	| { type: "recordKeywordSearch"; term: string }
	| { type: "signOut" }
	| FetchProductHistoryMessage
	| { type: "ping" }
	| GetAuthStateMessage
	| OpenAccountMessage
	| ToggleDebugModeMessage
	| ClearCacheMessage;

export interface AuthStateResponse {
	success: boolean;
	state?:
		| { status: "signed-out"; email: null; error?: undefined }
		| { status: "signed-in"; email: string | null; error?: undefined }
		| { status: "denied"; email: null; error: string };
	error?: string;
}

export interface ClearCacheResponse {
	success: boolean;
	error?: string;
	cacheSize?: number;
	queueCount?: number;
}
