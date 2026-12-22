import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';

const read = (relativePath: string) => readFileSync(new URL(relativePath, import.meta.url), 'utf8');

const compose = read('../compose.yml');
const dockerfile = read('../Dockerfile');
const caddyfile = read('../Caddyfile');

describe('health probe wiring', () => {
    it('points container, image, and Caddy probes at /health/live', () => {
        for (const [source, needle] of [
            [compose, 'http://127.0.0.1:8080/'],
            [compose, 'http://localhost/'],
            [dockerfile, 'http://127.0.0.1:8080/'],
            [caddyfile, 'health_uri'],
        ] as const) {
            const line = source.split('\n').find(candidate => candidate.includes(needle));
            expect(line).toBeDefined();
            expect(line).toContain('/health/live');
            expect(line).not.toContain('/api/health');
        }

        const liveHandle = caddyfile.indexOf('handle /health/live');
        const spaHandle = caddyfile.indexOf('    handle * {');
        expect(liveHandle).toBeGreaterThan(-1);
        expect(spaHandle).toBeGreaterThan(liveHandle);
    });

    it('sends MCP and OAuth discovery to the server, not the website', () => {
        const mcpPaths = caddyfile.match(/@mcp path (.+)/)?.[1]?.split(' ');
        expect(mcpPaths).toEqual([
            '/mcp',
            '/.well-known/oauth-protected-resource',
            '/.well-known/oauth-protected-resource/mcp',
        ]);
        expect(caddyfile).toMatch(/handle @mcp \{\s+reverse_proxy server:8080/);
        expect(caddyfile.indexOf('handle @mcp')).toBeLessThan(caddyfile.indexOf('    handle * {'));
    });
});
