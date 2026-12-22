import { spawnSync } from 'node:child_process';
import { existsSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { hasHeroUiArtifacts, heroUiPackageRoot } from './heroui-artifacts.mjs';

// WARNING: keep varlock version-pinned so it resolves identically before node_modules exists
const varlockSpec = 'varlock@1.16.1';

const repositoryRoot = join(dirname(fileURLToPath(import.meta.url)), '..');
const heroUiRoot = heroUiPackageRoot(repositoryRoot);
const skipInstall = process.argv.includes('--skip-install');

const main = () => {
    if (!skipInstall) {
        resolveInstallToken('MERCHBASE_GITHUB_NPM_TOKEN');
        resolveInstallToken('MERCHBASE_HUGEICONS_LICENSE_KEY');
    }
    process.env.HEROUI_AUTH_TOKEN ||= resolveInstallToken('HEROUI_PRO_CICD_TOKEN');

    if (!skipInstall) {
        run('bun', ['install', '--frozen-lockfile'], repositoryRoot);
    }

    if (hasHeroUiArtifacts(heroUiRoot)) {
        console.log('HeroUI React Pro is ready.');
        return;
    }

    const postinstall = join(heroUiRoot, 'dist/postinstall/index.js');
    if (!existsSync(postinstall)) {
        fail(
            'HeroUI React Pro bootstrap package is missing. Run `bun run setup` again after checking registry access.'
        );
    }

    console.log('Downloading the pinned HeroUI React Pro artifacts...');
    run(process.execPath, [postinstall], heroUiRoot);

    if (!hasHeroUiArtifacts(heroUiRoot)) {
        fail(
            'HeroUI React Pro authentication is required. HEROUI_PRO_CICD_TOKEN did not resolve; check 1Password access and try again.'
        );
    }

    // WARNING: a dev server started before this download caches a broken @heroui-pro/react that survives restart
    rmSync(join(repositoryRoot, 'apps/website/node_modules/.vite'), {
        force: true,
        recursive: true,
    });

    console.log('HeroUI React Pro is ready.');
};

const resolveInstallToken = name => {
    const existing = process.env[name]?.trim();
    if (existing) {
        return existing;
    }

    const result = spawnSync('bunx', [varlockSpec, 'printenv', name], {
        cwd: repositoryRoot,
        encoding: 'utf8',
        env: { ...process.env, RANKWRANGLER_RESOLVE_INSTALL_TOKENS: 'true' },
    });
    const value = result.status === 0 ? result.stdout.trim() : '';
    if (value) {
        process.env[name] = value;
        return value;
    }

    console.warn(
        `[setup] ${name} did not resolve from .env.schema; licensed installs may fail. Check 1Password access.`
    );
    return '';
};

const run = (command, args, cwd) => {
    const result = spawnSync(command, args, { cwd, env: process.env, stdio: 'inherit' });
    if (result.error) {
        fail(result.error.message);
    }
    if (result.status !== 0) {
        process.exit(result.status ?? 1);
    }
};

const fail = message => {
    console.error(message);
    process.exit(1);
};

main();
