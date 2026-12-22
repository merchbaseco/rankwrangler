import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import serverConfig from './vite.config';

const currentDirectory = dirname(fileURLToPath(import.meta.url));

export default defineConfig({
    ...serverConfig,
    build: {
        ...serverConfig.build,
        outDir: 'dist/scripts',
        emptyOutDir: true,
        rollupOptions: {
            ...serverConfig.build?.rollupOptions,
            input: resolve(currentDirectory, 'src/scripts/reclassify-merch-listings.ts'),
            output: { format: 'es', entryFileNames: 'reclassify-merch-listings.js' },
        },
    },
});
