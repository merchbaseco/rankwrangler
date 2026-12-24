import { core, react } from '@zknicker/lint';
import { defineConfig } from 'oxlint';
import { knownTestHits } from './lint/known-test-hits.mjs';
import { styleRulesOff } from './lint/style-rules-off.mjs';

const tests = ['**/*.test.{ts,tsx}'];

const filesOverComplexityLimit = [
    'apps/server/src/db/discovery-checkpoint.ts',
    'apps/server/src/db/discovery-work.ts',
    'apps/server/src/db/keyword-directory.ts',
    'apps/server/src/jobs/catalog-search.ts',
    'apps/server/src/services/keepa.ts',
    'apps/server/src/services/product-cutout-thumbnail-media.ts',
    'apps/server/src/services/product-history-operation-surface.ts',
    'apps/server/src/services/product-read-model.ts',
    'apps/server/src/services/spapi/catalog-product-mapper.ts',
    'apps/server/src/services/spapi/search-catalog-items-by-keyword.ts',
    'apps/website/src/features/keywords/keyword-filters.ts',
    'apps/website/src/features/product/product-figures.tsx',
    'apps/website/src/features/product/product-page.tsx',
    'packages/history-chart/rank-history-chart.tsx',
];

const filesWithUnstableMemoInputs = [
    'apps/website/src/features/explore/explore-kpis.tsx',
    'apps/website/src/features/keywords/keyword-kpis.tsx',
    'apps/website/src/hooks/use-live-relative-time.ts',
];

export default defineConfig({
    extends: [core, react],
    env: { ...core.env, node: true },
    globals: { Bun: 'readonly', chrome: 'readonly' },
    ignorePatterns: [
        ...(core.ignorePatterns ?? []),
        '**/dist/**',
        '.claude/**',
        'apps/extension/safari-extension/**',
        'apps/server/drizzle/**',
        'packages/http-client/src/app-router.d.ts',
        'tooling/**',
    ],
    jsPlugins: [{ name: 'rankwrangler', specifier: './lint/plugin.mjs' }],
    rules: {
        ...styleRulesOff,
        complexity: ['error', 20],
        eqeqeq: ['error', 'always', { null: 'ignore' }],
        'no-empty': ['error', { allowEmptyCatch: true }],
        'no-unused-vars': ['error', { argsIgnorePattern: '^_', ignoreRestSiblings: true }],
        ...knownTestHits,
    },
    overrides: [
        { files: filesOverComplexityLimit, rules: { complexity: 'off' } },
        { files: filesWithUnstableMemoInputs, rules: { 'react/exhaustive-deps': 'off' } },
        {
            files: ['apps/server/src/**/*.ts'],
            excludeFiles: tests,
            rules: { 'rankwrangler/stored-answer-owner': 'error' },
        },
        {
            files: ['apps/website/src/**/*.{ts,tsx}'],
            excludeFiles: tests,
            rules: {
                'rankwrangler/class-conventions': 'error',
                'rankwrangler/heroui-compound-children': 'error',
                'rankwrangler/heroui-dialog-form': 'error',
                'rankwrangler/heroui-layout-classes': 'error',
                'rankwrangler/heroui-spacing-override': 'error',
                'rankwrangler/no-text-glyphs': 'error',
                'no-restricted-imports': [
                    'error',
                    {
                        paths: [
                            {
                                name: '@hugeicons/react',
                                message: 'Render icons through components/ui/icon.tsx.',
                            },
                            { name: 'lucide-react', message: 'Use HeroUI and Hugeicons.' },
                        ],
                        patterns: [
                            { group: ['@base-ui-components/*'], message: 'Use HeroUI components.' },
                        ],
                    },
                ],
            },
        },
        {
            files: ['apps/extension/src/scripts/content/**/*.{ts,tsx}'],
            rules: {
                'no-restricted-imports': [
                    'error',
                    {
                        patterns: [
                            {
                                group: ['**/db', '**/db/*'],
                                message:
                                    'Content scripts run on amazon.com, so this opens a second, empty database. Ask the service worker.',
                            },
                        ],
                    },
                ],
            },
        },
        {
            files: ['apps/website/src/components/ui/icon.tsx'],
            rules: { 'no-restricted-imports': 'off' },
        },
        {
            files: ['apps/website/src/features/**/*.tsx'],
            excludeFiles: tests,
            rules: {
                'react/forbid-component-props': ['error', { forbid: ['onClick'] }],
                'react/forbid-dom-props': ['error', { forbid: ['onClick'] }],
                'react/forbid-elements': [
                    'error',
                    {
                        forbid: [
                            { element: 'button', message: 'Use HeroUI Button or Link.' },
                            { element: 'table', message: 'Use HeroUI DataGrid.' },
                            { element: 'tr', message: 'Use HeroUI DataGrid.' },
                            { element: 'td', message: 'Use HeroUI DataGrid.' },
                            { element: 'th', message: 'Use HeroUI DataGrid.' },
                        ],
                    },
                ],
            },
        },
        {
            files: ['apps/server/test/**/*.db.test.ts'],
            rules: { 'zknicker/no-wall-clock-in-tests': 'off' },
        },
    ],
});
