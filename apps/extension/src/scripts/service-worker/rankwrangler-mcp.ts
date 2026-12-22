import { getExtensionToken } from "./extension-auth";
import { createMcpClient } from "./mcp-client";

const RANKWRANGLER_MCP_URL = "https://rankwrangler-api.merchbase.co/mcp";

export const rankWranglerMcp = createMcpClient({
	url: RANKWRANGLER_MCP_URL,
	getToken: getExtensionToken,
	fetch: (url, init) => fetch(url, init),
});
