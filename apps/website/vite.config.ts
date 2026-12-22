import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import tsconfigPaths from 'vite-tsconfig-paths';
import serverPackageJson from '../server/package.json' with { type: 'json' };

const rootDir = resolve(fileURLToPath(new URL('.', import.meta.url)));
const envDir = resolve(rootDir, '../..');

// WARNING: leave envDir unset so a stray .env.local can't override the values varlock supplies.
export default defineConfig(() => {
    const apiProxyTarget =
        process.env.RANKWRANGLER_WEBSITE_API_PROXY_TARGET ?? 'http://localhost:8080';
    // WARNING: not 'localhost', which can bind only ::1. Loopback keeps the dev server and seed data off the network.
    const devHost = process.env.RANKWRANGLER_DEV_HOST ?? '127.0.0.1';
    const appVersion =
        process.env.VITE_RANKWRANGLER_APP_VERSION || serverPackageJson.version;

    return {
        define: {
            'import.meta.env.VITE_RANKWRANGLER_APP_VERSION': JSON.stringify(appVersion),
        },
        plugins: [react(), tailwindcss(), tsconfigPaths()],
        server: {
            host: devHost,
            port: 5173,
            strictPort: false,
            fs: {
                allow: [envDir, rootDir],
            },
            proxy: {
                '/api': {
                    target: apiProxyTarget,
                    changeOrigin: true,
                    secure: false,
                    ws: true,
                },
            },
        },
        build: {
            outDir: 'dist',
            emptyOutDir: true,
        },
    };
});
