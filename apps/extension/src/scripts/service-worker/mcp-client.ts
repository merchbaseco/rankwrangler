import { z } from "zod";

export type McpToolErrorCode =
	| "SIGNED_OUT"
	| "OFFLINE"
	| "UNAUTHORIZED"
	| "FORBIDDEN"
	| "RATE_LIMITED"
	| "TEMPORARILY_UNAVAILABLE"
	| "INVALID_INPUT"
	| "NOT_FOUND"
	| "INTERNAL_ERROR";

/** A RankWrangler MCP tool that did not return data, with the server's standard error code. */
export class McpToolError extends Error {
	readonly code: McpToolErrorCode;
	readonly retryAfterSeconds: number | undefined;

	constructor(
		code: McpToolErrorCode,
		message: string,
		retryAfterSeconds?: number
	) {
		super(message);
		this.name = "McpToolError";
		this.code = code;
		this.retryAfterSeconds = retryAfterSeconds;
	}
}

export interface McpClientDependencies {
	url: string;
	getToken: () => Promise<string | null>;
	fetch: (url: string, init: RequestInit) => Promise<Response>;
}

const PROTOCOL_VERSION = "2025-06-18";

/**
 * Calls RankWrangler's hosted MCP tools. The server is sessionless, so each call is one
 * `tools/call` POST with no `initialize` round trip; the tool's `data` comes back, or an
 * `McpToolError` carrying the server's standard error code.
 */
export const createMcpClient = ({
	url,
	getToken,
	fetch,
}: McpClientDependencies) => {
	let nextId = 1;

	const callTool = async (
		name: string,
		args: Readonly<Record<string, unknown>>
	): Promise<unknown> => {
		const token = await getToken().catch(() => null);
		if (!token) {
			throw new McpToolError("SIGNED_OUT", "Not signed in.");
		}
		const id = nextId++;
		let response: Response;
		try {
			response = await fetch(url, {
				method: "POST",
				headers: {
					Accept: "application/json, text/event-stream",
					Authorization: `Bearer ${token}`,
					"Content-Type": "application/json",
					"MCP-Protocol-Version": PROTOCOL_VERSION,
				},
				body: JSON.stringify({
					jsonrpc: "2.0",
					id,
					method: "tools/call",
					params: { name, arguments: args },
				}),
			});
		} catch {
			throw new McpToolError("OFFLINE", "RankWrangler is unreachable.");
		}
		if (!response.ok) {
			throw httpError(response.status);
		}
		const message = readJsonRpcMessage(
			await response.text(),
			response.headers.get("content-type"),
			id
		);
		if (message.error) {
			throw new McpToolError(
				message.error.code === INVALID_PARAMS
					? "INVALID_INPUT"
					: "INTERNAL_ERROR",
				message.error.message
			);
		}
		const content = message.result?.structuredContent;
		if (content?.error) {
			throw new McpToolError(
				content.error.code,
				content.error.message,
				content.error.retryAfterSeconds
			);
		}
		return content?.data;
	};

	return { callTool };
};

const INVALID_PARAMS = -32_602;

const toolErrorSchema = z.object({
	code: z.enum([
		"UNAUTHORIZED",
		"FORBIDDEN",
		"RATE_LIMITED",
		"TEMPORARILY_UNAVAILABLE",
		"INVALID_INPUT",
		"NOT_FOUND",
		"INTERNAL_ERROR",
	]),
	message: z.string(),
	retryAfterSeconds: z.number().optional(),
});

const jsonRpcMessageSchema = z.object({
	id: z.union([z.number(), z.string(), z.null()]).optional(),
	result: z
		.object({
			structuredContent: z
				.object({
					data: z.unknown().optional(),
					error: toolErrorSchema.optional(),
				})
				.optional(),
		})
		.optional(),
	error: z.object({ code: z.number(), message: z.string() }).optional(),
});

type JsonRpcMessage = z.infer<typeof jsonRpcMessageSchema>;

/** The response is one JSON body or an SSE stream whose `data:` events carry JSON-RPC messages. */
const readJsonRpcMessage = (
	body: string,
	contentType: string | null,
	id: number
): JsonRpcMessage => {
	const candidates = contentType?.includes("text/event-stream")
		? sseEvents(body)
		: [body];
	for (const candidate of candidates) {
		const parsed = jsonRpcMessageSchema.safeParse(safeJson(candidate));
		if (parsed.success && parsed.data.id === id) {
			return parsed.data;
		}
	}
	throw new McpToolError(
		"INTERNAL_ERROR",
		"RankWrangler returned an unreadable response."
	);
};

const sseEvents = (body: string) =>
	body
		.split(EVENT_SEPARATOR)
		.map((event) =>
			event
				.split(LINE_SEPARATOR)
				.filter((line) => line.startsWith("data:"))
				.map((line) => line.slice("data:".length).trimStart())
				.join("\n")
		)
		.filter((data) => data.length > 0);

const EVENT_SEPARATOR = /\r?\n\r?\n/u;
const LINE_SEPARATOR = /\r?\n/u;

const safeJson = (text: string): unknown => {
	try {
		return JSON.parse(text);
	} catch {
		return null;
	}
};

const httpError = (status: number) => {
	if (status === 401) {
		return new McpToolError("UNAUTHORIZED", "Sign-in was not accepted.");
	}
	if (status === 403) {
		return new McpToolError("FORBIDDEN", "Access denied.");
	}
	if (status === 429) {
		return new McpToolError("RATE_LIMITED", "Daily allowance is exhausted.");
	}
	return new McpToolError(
		status >= 500 ? "TEMPORARILY_UNAVAILABLE" : "INTERNAL_ERROR",
		`RankWrangler answered ${status}.`
	);
};
