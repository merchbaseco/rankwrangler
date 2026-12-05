import { afterEach, describe, expect, it } from 'bun:test';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import Fastify from 'fastify';
import type { McpAuthDependencies } from './auth';
import { registerRankWranglerMcpRoutes } from './http';
import type { RankWranglerMcpDataSource } from './types';

const issuer = 'https://thearcade.cloudflareaccess.com';

describe('RankWrangler hosted MCP HTTP routes', () => {
    const apps: ReturnType<typeof Fastify>[] = [];

    afterEach(async () => {
        await Promise.all(apps.splice(0).map(app => app.close()));
    });

    it('publishes protected-resource metadata for the canonical MCP URL', async () => {
        const app = await createApp();
        const response = await app.inject({
            headers: { host: 'rankwrangler.merchbase.co' },
            method: 'GET',
            url: '/.well-known/oauth-protected-resource/mcp',
        });

        expect(response.statusCode).toBe(200);
        expect(response.json()).toMatchObject({
            authorization_servers: [issuer],
            resource: 'https://rankwrangler.merchbase.co/mcp',
        });
    });

    it('returns OAuth discovery metadata when the MCP caller is unauthenticated', async () => {
        const app = await createApp();
        const response = await app.inject({
            headers: { host: 'rankwrangler-api.merchbase.co' },
            method: 'POST',
            payload: initializePayload(),
            url: '/mcp',
        });

        expect(response.statusCode).toBe(401);
        expect(response.headers['www-authenticate']).toBe(
            'Bearer realm="RankWrangler", resource_metadata="https://rankwrangler-api.merchbase.co/.well-known/oauth-protected-resource/mcp"'
        );
    });

    it('publishes metadata and OAuth challenges for the requested canonical or alias host', async () => {
        const app = await createApp();
        for (const host of ['rankwrangler.merchbase.co', 'rankwrangler-api.merchbase.co']) {
            for (const url of [
                '/.well-known/oauth-protected-resource',
                '/.well-known/oauth-protected-resource/mcp',
            ]) {
                const response = await app.inject({ headers: { host }, method: 'GET', url });
                expect(response.statusCode).toBe(200);
                expect(response.json().resource).toBe(`https://${host}/mcp`);
                expect(response.json().authorization_servers).toEqual([issuer]);
            }

            const challenge = await app.inject({
                headers: { host },
                method: 'POST',
                payload: initializePayload(),
                url: '/mcp',
            });
            expect(challenge.statusCode).toBe(401);
            expect(challenge.headers['www-authenticate']).toContain(
                `resource_metadata="https://${host}/.well-known/oauth-protected-resource/mcp"`
            );
        }
    });

    it('accepts native MCP POSTs without Origin on the canonical and alias hosts', async () => {
        const authorize = async () => ({
            merchbaseUserId: 'mbu_test',
            principal: { id: 'principal_test' },
        });
        const app = await createApp({ authorize });

        for (const host of ['rankwrangler.merchbase.co', 'rankwrangler-api.merchbase.co']) {
            const response = await app.inject({
                headers: {
                    accept: 'application/json, text/event-stream',
                    'cf-access-jwt-assertion': 'origin-assertion',
                    host,
                },
                method: 'POST',
                payload: initializePayload(),
                url: '/mcp',
            });
            expect(response.statusCode).toBe(200);
        }
    });

    it('accepts browser-extension origins and rejects plain-http web origins', async () => {
        const app = await createApp({
            authorize: async () => ({
                merchbaseUserId: 'mbu_test',
                principal: { id: 'principal_test' },
            }),
        });
        const post = (origin: string) =>
            app.inject({
                headers: {
                    accept: 'application/json, text/event-stream',
                    'cf-access-jwt-assertion': 'origin-assertion',
                    host: 'rankwrangler-api.merchbase.co',
                    origin,
                },
                method: 'POST',
                payload: initializePayload(),
                url: '/mcp',
            });

        for (const origin of [
            'chrome-extension://hfoliiddbbblflnaakfggibiiphalbnc',
            'safari-web-extension://0F0B9A0E-1D4C-4E58-9C2D-2B1E5E0A7C11',
        ]) {
            expect((await post(origin)).statusCode).toBe(200);
        }
        expect((await post('http://attacker.example')).statusCode).toBe(403);
    });

    it('serves a real sessionless MCP client through initialize, tools/list, and close', async () => {
        const app = await createApp({
            authorize: async () => ({
                merchbaseUserId: 'mbu_test',
                principal: { id: 'principal_test' },
            }),
        });
        const address = await app.listen({ host: '127.0.0.1', port: 0 });
        const client = new Client({ name: 'rankwrangler-http-test', version: '1.0.0' });
        const transport = new StreamableHTTPClientTransport(new URL('/mcp', address), {
            requestInit: {
                headers: {
                    'cf-access-jwt-assertion': 'origin-assertion',
                    host: 'rankwrangler.merchbase.co',
                },
            },
        });

        try {
            await client.connect(transport);
            const result = await client.listTools();

            expect(transport.sessionId).toBeUndefined();
            expect(result.tools.map(tool => tool.name).sort()).toEqual([
                'rankwrangler_keyword',
                'rankwrangler_product',
                'rankwrangler_status',
            ]);
        } finally {
            await client.close();
        }
    });

    it('rejects an untrusted raw Host even when X-Forwarded-Host is canonical', async () => {
        const app = await createApp();
        const response = await app.inject({
            headers: {
                host: 'attacker.example',
                'x-forwarded-host': 'rankwrangler.merchbase.co',
            },
            method: 'POST',
            payload: initializePayload(),
            url: '/mcp',
        });

        expect(response.statusCode).toBe(401);
        const metadata = await app.inject({
            headers: { host: 'attacker.example' },
            method: 'GET',
            url: '/.well-known/oauth-protected-resource/mcp',
        });
        expect(metadata.statusCode).toBe(401);
    });

    it('returns neutral temporary unavailability when the OAuth backend fails', async () => {
        const app = await createApp();
        const response = await app.inject({
            headers: {
                host: 'rankwrangler-api.merchbase.co',
                'cf-access-jwt-assertion': 'origin-assertion',
            },
            method: 'POST',
            payload: initializePayload(),
            url: '/mcp',
        });

        expect(response.statusCode).toBe(503);
        expect(response.json()).toEqual({
            error: 'RankWrangler MCP authentication is temporarily unavailable.',
        });
    });

    it('rejects insecure remote origins before authentication', async () => {
        const app = await createApp();
        const response = await app.inject({
            headers: {
                host: 'rankwrangler.merchbase.co',
                origin: 'http://attacker.example',
            },
            method: 'POST',
            payload: initializePayload(),
            url: '/mcp',
        });

        expect(response.statusCode).toBe(403);
        expect(response.json()).toEqual({ error: 'Invalid Origin' });
    });

    const createApp = async (auth?: McpAuthDependencies<{ id: string }>) => {
        const app = Fastify();
        apps.push(app);
        await registerRankWranglerMcpRoutes(app, {
            auth: auth ?? {
                authorize: () =>
                    Promise.reject(new Error('Authentication should stop before authorization.')),
            },
            createDataSource: () => mcpDataSource,
            issuer,
        });
        return app;
    };
});

const mcpDataSource: RankWranglerMcpDataSource = {
    status: async () => ({
        service: 'rankwrangler',
        status: 'ready',
        capabilities: {
            product: ['get', 'getMany', 'search', 'history'],
            keyword: ['get', 'list'],
        },
    }),
    product: {
        get: async input => ({ operation: 'get', data: { asin: input.asin } }),
        getMany: async input => ({ operation: 'getMany', data: input }),
        search: async input => ({ operation: 'search', data: { term: input.term } }),
        history: async input => ({ operation: 'history', data: { asin: input.asin } }),
        contactSheet: async () => null,
    },
    keyword: {
        get: async input => ({ operation: 'get', data: { keyword: input.keyword } }),
        list: async input => ({ operation: 'list', data: { term: input.term } }),
    },
};

const initializePayload = () => ({
    id: 1,
    jsonrpc: '2.0',
    method: 'initialize',
    params: {
        capabilities: {},
        clientInfo: { name: 'test', version: '1.0.0' },
        protocolVersion: '2025-06-18',
    },
});
