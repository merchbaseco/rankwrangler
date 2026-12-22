import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { delimiter, join } from "node:path";
import { requireBakedRevision, requireDeployRevision } from "./deploy-revision";

const bootstrapName = "DEPLOY_AGENT_PRODUCTION_OP_TOKEN";
const operatorIdentity =
    "op://Automation/Production Varlock - Mac Mini/credential";
const installTokenNames = [
    "MERCHBASE_GITHUB_NPM_TOKEN",
    "MERCHBASE_HUGEICONS_LICENSE_KEY",
    "HEROUI_PRO_CICD_TOKEN",
] as const;
const composeFile = "apps/server/compose.yml";
const projectName = "rankwrangler";

const dryRun = process.argv.includes("--dry-run");

if (existsSync(".env")) {
    console.error(
        "A .env file exists in the deploy checkout. Varlock loads it at higher precedence than .env.schema, " +
            "which silently overrides resolved values and breaks op() resolution. Move it aside before deploying — " +
            "every value it holds now lives in 1Password."
    );
    process.exit(1);
}

const binDirectories = [
    join(process.cwd(), "node_modules", ".bin"),
    join(process.cwd(), "apps", "server", "node_modules", ".bin"),
];

const environment: NodeJS.ProcessEnv = {
    ...process.env,
    PATH: [...binDirectories, process.env.PATH ?? ""].join(delimiter),
    // WARNING: without this pin varlock infers development outside CI and ships Development-vault secrets to prod
    VARLOCK_ENV: "production",
};

if (!process.env[bootstrapName]) {
    const reexec = spawnSync(
        "op",
        ["run", "--", "bun", process.argv[1] ?? "", ...process.argv.slice(2)],
        {
            env: { ...environment, [bootstrapName]: operatorIdentity },
            stdio: "inherit",
        }
    );
    process.exit(reexec.status ?? 1);
}

const varlockRun = (args: string[], env = environment) =>
    spawnSync("bunx", ["varlock", "run", "--", ...args], {
        env,
        stdio: "inherit",
    });

const printenv = (name: string, extraEnv: NodeJS.ProcessEnv = {}) => {
    const fetched = spawnSync("bunx", ["varlock", "printenv", name], {
        env: { ...environment, ...extraEnv },
        encoding: "utf8",
    });
    return fetched.status === 0 ? (fetched.stdout ?? "").trim() : "";
};

for (const installTokenName of installTokenNames) {
    if (!environment[installTokenName]) {
        // WARNING: op(development, ...) cannot resolve under VARLOCK_ENV=production; keep this set to development
        const token = printenv(installTokenName, {
            VARLOCK_ENV: "development",
            RANKWRANGLER_RESOLVE_INSTALL_TOKENS: "true",
        });
        if (token) {
            environment[installTokenName] = token;
        }
    }
    if (!environment[installTokenName]) {
        console.error(
            `${installTokenName} did not resolve; the image build cannot install private or licensed packages.`
        );
        process.exit(1);
    }
}

// WARNING: `varlock run` strips @internal items; a build under it gets empty BuildKit secrets
const buildEnvironment: NodeJS.ProcessEnv = { ...environment };
const caddyArgNames = [
    ...readFileSync(join("apps", "server", "Dockerfile.caddy"), "utf8").matchAll(
        /^ARG\s+([A-Z][A-Z0-9_]*)/gmu
    ),
].map((match) => match[1]);

for (const name of caddyArgNames) {
    buildEnvironment[name] = printenv(name);
}

const composeArgs = [
    "-p", projectName,
    "-f", composeFile,
    "-f", "apps/server/compose.planetscale.yml",
];

if (dryRun) {
    const rendered = spawnSync(
        "bunx",
        ["varlock", "run", "--", "docker", "compose", ...composeArgs, "config"],
        { env: buildEnvironment, encoding: "utf8" }
    );
    if (rendered.status !== 0) {
        console.error("Dry run failed to render the Compose configuration.");
        console.error(rendered.stderr ?? "");
        process.exit(rendered.status ?? 1);
    }
    // WARNING: the rendered Compose config holds resolved secrets; print only its shape, never its contents
    const services = [
        ...(rendered.stdout ?? "").matchAll(/^ {2}([a-z][a-z0-9-]*):$/gmu),
    ].map((match) => match[1]);
    console.log(
        `Dry run OK: schema resolved and Compose rendered ${services.length} services (${services.join(", ")}).`
    );
    process.exit(0);
}

const revision = requireDeployRevision();

console.log(
    "Building images. Compose warnings about unset runtime variables are expected here — the build only consumes build arguments and the install tokens."
);

const build = spawnSync(
    "docker",
    ["compose", ...composeArgs, "build", "--build-arg", `BUILD_REVISION=${revision}`],
    { env: buildEnvironment, stdio: "inherit" }
);
if (build.status !== 0) {
    console.error("Image build failed; deploy not attempted.");
    process.exit(build.status ?? 1);
}

requireBakedRevision(composeArgs, revision, buildEnvironment);

const migrationTarget =
    printenv("RANKWRANGLER_DATABASE_MIGRATION_TARGET") || "pre-cutover";

if (migrationTarget === "pre-cutover") {
    // WARNING: pre-cutover migrates while the old server keeps running; its migrations must be additive only
    const migrated = varlockRun([
        "docker",
        "compose",
        ...composeArgs,
        "run",
        "--rm",
        "--no-deps",
        "server",
        "node",
        "dist/index.js",
        "--migrate-only",
    ]);
    if (migrated.status !== 0) {
        process.exit(migrated.status ?? 1);
    }
    console.log(
        "Pre-cutover schema prepared; existing production containers remain unchanged."
    );
    process.exit(0);
}

if (migrationTarget !== "latest") {
    console.error(
        `Unsupported RANKWRANGLER_DATABASE_MIGRATION_TARGET: ${migrationTarget}`
    );
    process.exit(1);
}

const verifiedCutover = varlockRun([
    "docker",
    "compose",
    ...composeArgs,
    "run",
    "--rm",
    "--no-deps",
    "server",
    "node",
    "dist/index.js",
    "--verify-cutover",
]);
if (verifiedCutover.status !== 0) {
    console.error("Central-auth cutover is not applied; containers not replaced.");
    process.exit(verifiedCutover.status ?? 1);
}

// WARNING: schema removals must never race an old process that still reads or writes them; stop it first
const stopped = varlockRun(["docker", "compose", ...composeArgs, "stop", "server"]);
if (stopped.status !== 0) {
    console.error("Could not stop the old server; migration not attempted.");
    process.exit(stopped.status ?? 1);
}

const migrated = varlockRun([
    "docker",
    "compose",
    ...composeArgs,
    "run",
    "--rm",
    "--no-deps",
    "server",
    "node",
    "dist/index.js",
    "--migrate-only",
]);
if (migrated.status !== 0) {
    console.error("Database migration failed; server remains stopped. Verify schema before recovery.");
    process.exit(migrated.status ?? 1);
}

const verifiedMigrations = varlockRun([
    "docker",
    "compose",
    ...composeArgs,
    "run",
    "--rm",
    "--no-deps",
    "server",
    "node",
    "dist/index.js",
    "--verify-migrations",
]);
if (verifiedMigrations.status !== 0) {
    console.error("Migration verification failed; server remains stopped. Verify schema before recovery.");
    process.exit(verifiedMigrations.status ?? 1);
}

const up = varlockRun(["docker", "compose", ...composeArgs, "up", "-d"]);
if (up.status !== 0) {
    process.exit(up.status ?? 1);
}

varlockRun(["docker", "compose", ...composeArgs, "ps"]);

const verified = spawnSync("bun", ["scripts/verify-deployed-secrets.ts"], {
    env: environment,
    stdio: "inherit",
});

// WARNING: prune dangling images only; never volumes, never a blanket `system prune`
spawnSync("docker", ["image", "prune", "-f"], {
    env: environment,
    stdio: "inherit",
});

process.exit(verified.status ?? 1);
