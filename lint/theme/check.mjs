import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
    herouiStyles,
    hiddenState,
    literalColours,
    pxRadii,
    spacingRepoints,
    textGlyphs,
} from './css-rules.mjs';
import { herouiStyleExceptions, spacingScopes } from './exceptions.mjs';
import proBlocks from './pro-blocks.json' with { type: 'json' };

const website = new URL('../../apps/website/', import.meta.url);
const themeDir = new URL('src/styles/theme/', website);
const proStyles = new URL('node_modules/@heroui-pro/react/dist/css/components', website);
const tokenFiles = new Set(['palette.css', 'tokens.css']);

const blocksIn = dir =>
    readdirSync(dir)
        .filter(name => name.endsWith('.css') && name !== 'index.css')
        .map(name => name.slice(0, -4));
const blocks = [
    ...blocksIn(new URL('node_modules/@heroui/styles/dist/components', website)),
    ...proBlocks,
];

const problems = [];
const report = (file, message, hits) =>
    problems.push(...hits.map(hit => `${fileURLToPath(new URL(file, themeDir))}: ${message}: ${hit}`));
const styled = new Set();
const scopes = new Set();

for (const file of readdirSync(themeDir).filter(name => name.endsWith('.css'))) {
    const css = readFileSync(new URL(file, themeDir), 'utf8');
    report(file, 'draw icons with components/ui/icon.tsx, not text', textGlyphs(css));
    for (const selector of spacingRepoints(css)) {
        scopes.add(selector);
        if (!(selector in spacingScopes)) {
            report(file, 'only the scopes in exceptions.mjs change --spacing', [selector]);
        }
    }
    if (file !== 'palette.css') {
        report(file, 'colours come from palette.css', literalColours(css));
    }
    if (tokenFiles.has(file)) {
        continue;
    }
    report(file, 'radii come from tokens', pxRadii(css));
    report(file, 'do not hide a HeroUI part or its state', hiddenState(css, blocks));
    for (const hit of herouiStyles(css, blocks)) {
        styled.add(`${file} ${hit}`);
        if (!(`${file} ${hit}` in herouiStyleExceptions)) {
            report(file, 'set tokens or layout on HeroUI selectors, or add a reasoned exception', [hit]);
        }
    }
}

const stale = [
    ...Object.keys(herouiStyleExceptions).filter(entry => !styled.has(entry)),
    ...Object.keys(spacingScopes).filter(entry => !scopes.has(entry)),
];
problems.push(...stale.map(entry => `lint/theme/exceptions.mjs: no longer needed: ${entry}`));

if (existsSync(proStyles) && blocksIn(proStyles).sort().join() !== [...proBlocks].sort().join()) {
    problems.push('lint/theme/pro-blocks.json: out of step with the installed HeroUI Pro styles');
}

if (problems.length > 0) {
    console.error(problems.join('\n'));
    process.exitCode = 1;
}
