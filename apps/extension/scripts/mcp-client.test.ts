import { expect, test } from "bun:test";
import {
	createMcpClient,
	McpToolError,
} from "../src/scripts/service-worker/mcp-client";

const URL = "https://rankwrangler-api.merchbase.co/mcp";

const client = (
	respond: (body: { id: number }) => Response,
	token: string | null = "token"
) => {
	const requests: { headers: Record<string, string>; body: unknown }[] = [];
	const mcp = createMcpClient({
		url: URL,
		getToken: () => Promise.resolve(token),
		fetch: (_url, init) => {
			const body = JSON.parse(String(init.body));
			requests.push({ headers: init.headers as Record<string, string>, body });
			return Promise.resolve(respond(body));
		},
	});
	return { mcp, requests };
};

const sse = (message: unknown) =>
	new Response(`event: message\ndata: ${JSON.stringify(message)}\n\n`, {
		headers: { "content-type": "text/event-stream" },
	});

test("a tool call is one sessionless tools/call POST that returns the tool's data", async () => {
	const { mcp, requests } = client(({ id }) =>
		sse({
			jsonrpc: "2.0",
			id,
			result: { structuredContent: { data: [{ asin: "B000000001" }] } },
		})
	);
	const data = await mcp.callTool("rankwrangler_product", {
		operation: "getMany",
		asins: ["B000000001"],
	});
	expect(data).toEqual([{ asin: "B000000001" }]);
	expect(requests).toHaveLength(1);
	expect(requests[0]?.headers.Authorization).toBe("Bearer token");
	expect(requests[0]?.body).toMatchObject({
		method: "tools/call",
		params: {
			name: "rankwrangler_product",
			arguments: { operation: "getMany" },
		},
	});
});

test("a tool error keeps the server's code and retry hint", async () => {
	const { mcp } = client(({ id }) =>
		Response.json({
			jsonrpc: "2.0",
			id,
			result: {
				isError: true,
				structuredContent: {
					error: {
						code: "RATE_LIMITED",
						message: "Daily allowance is exhausted.",
						retryable: true,
						retryAfterSeconds: 3600,
					},
				},
			},
		})
	);
	const error = await mcp.callTool("rankwrangler_status", {}).catch((e) => e);
	expect(error).toBeInstanceOf(McpToolError);
	expect(error).toMatchObject({
		code: "RATE_LIMITED",
		retryAfterSeconds: 3600,
	});
});

test("no token, a rejected token, and an unreadable body each fail with their own code", async () => {
	const signedOut = client(() => new Response(), null).mcp;
	const rejected = client(() => new Response("", { status: 401 })).mcp;
	const garbled = client(() => new Response("<html>")).mcp;
	for (const [mcp, code] of [
		[signedOut, "SIGNED_OUT"],
		[rejected, "UNAUTHORIZED"],
		[garbled, "INTERNAL_ERROR"],
	] as const) {
		await expect(mcp.callTool("rankwrangler_status", {})).rejects.toMatchObject(
			{
				code,
			}
		);
	}
});
