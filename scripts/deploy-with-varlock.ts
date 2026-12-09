import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { delimiter, join } from "node:path";
import { requireBakedRevision, requireDeployRevision } from "./deploy-revision";

/**
 * The production deploy runs under the deploy-agent role: every venue that
 * deploys supplies its own 1Password identity under
 * DEPLOY_AGENT_PRODUCTION_OP_TOKEN. The self-hosted GitHub Actions runner
 * injects the GitHub deploy agent's token from the `production` environment
 * (main only) — the
 * preferred path, identical to the Workers repos. When no identity is present
 * this is a supervised operator run, so the script re-execs itself under
 * `op run`, resolving the Mac Mini identity through 1Password desktop
 * authorization.
 *
 * Delivery is Docker Compose rather than a Worker upload: the schema is
 * resolved into the process environment and Compose interpolates `${VAR}` from
 * there. No `--env-file` and no generated plaintext env file is involved
 * anywhere in this path.
 *
 * Runtime steps run under `varlock run`. The image build cannot, because
 * `varlock run` strips @internal items and the build needs the install token —
 * so it gets an explicitly constructed environment instead.
 */
const bootstrapName = "DEPLOY_AGENT_PRODUCTION_OP_TOKEN";
const operatorIdentity =
    "op://Automation/Production Varlock - Mac Mini/credential";
// Install credentials the image builds mount as BuildKit secrets: private
// @merchbaseco/* packages, the licensed @hugeicons-pro scope, and the licensed
// HeroUI Pro dist download (website image).
const installTokenNames = [
    "MERCHBASE_GITHUB_NPM_TOKEN",
    "MERCHBASE_HUGEICONS_LICENSE_KEY",
    "HEROUI_PRO_CICD_TOKEN",
] as const;
const composeFile = "apps/server/compose.yml";
const projectName = "rankwrangler";

const dryRun = process.argv.includes("--dry-run");

// A leftover .env in the deploy checkout silently poisons the whole resolution:
// varlock loads it at higher precedence than the schema, so its stale values
// win, its `$` sequences are parsed as ref() expressions, and — once one item
// fails to parse — every op() reference in the file reports "Unable to
// authenticate with 1Password". That is how a superseded .env took BidBeacon's
// production down after its migration: the database password arrived truncated
// at its first `$`.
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
    // The schema's `@currentEnv=$VARLOCK_ENV` otherwise falls back to
    // varlock's own inference, which resolves `development` anywhere outside
    // CI. That would deliver Development-vault credentials to the production
    // stack, so the production lifecycle is pinned here rather than left to
    // the operator's shell.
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

// The Docker builds install private and licensed packages through BuildKit
// secret mounts, which Compose reads from the process environment. On the
// Actions runner the workflow supplies them (`github.token` and repository
// secrets), which is the preferred path and needs no 1Password access at all.
//
// The operator fallback resolves it from the Development vault, NOT the
// production lifecycle: install credentials belong to the development
// lifecycle, and under VARLOCK_ENV=production the development 1Password client
// has no usable authentication (its bootstrap is empty and `allowAppAuth` is
// false), so an op(development, ...) reference cannot resolve there.
for (const installTokenName of installTokenNames) {
    if (!environment[installTokenName]) {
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

// `varlock run` strips @internal items from the child environment, so the
// image build cannot run under it: Compose would see empty BuildKit secrets
// and the private and licensed installs would fail. Build with an explicit
// environment instead. Every website build argument is @public, and the ARG
// list in Dockerfile.caddy is the single source for which ones exist — the
// contract check keeps it in step with compose.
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

// Dry run stops here: rendering the Compose configuration forces every op()
// reference in the schema to resolve and every `${VAR}` in compose.yml to
// interpolate, so a missing 1Password item or an unset name fails before
// anything is built or replaced.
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
    // The rendered document contains resolved secrets, so only its shape is
    // reported — never its contents.
    const services = [
        ...(rendered.stdout ?? "").matchAll(/^ {2}([a-z][a-z0-9-]*):$/gmu),
    ].map((match) => match[1]);
    console.log(
        `Dry run OK: schema resolved and Compose rendered ${services.length} services (${services.join(", ")}).`
    );
    process.exit(0);
}

const revision = requireDeployRevision();

// Compose parses the whole file and will warn that the server's runtime
// variables are "not set" during the build. That is expected and harmless:
// the build only needs the website build arguments and the install tokens, and
// the runtime values are supplied under `varlock run` at `up` time. Say so in
// the log so the warnings are not misread as a blank deploy.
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
    // Additive migrations only; the running containers are left in place.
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

// Schema removals must never race an old process that still reads or writes them.
// Images are ready, so only the migration and container swap need downtime.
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

// Deploy-time guard: name-diff what Docker actually baked into the container
// against the schema's sensitivity split.
const verified = spawnSync("bun", ["scripts/verify-deployed-secrets.ts"], {
    env: environment,
    stdio: "inherit",
});

// Mac mini hygiene. Every deploy rebuilds the image and leaves the previous one
// dangling, so without this they pool on the host between deploys. Dangling
// images only — never volumes, and never a blanket `system prune`.
spawnSync("docker", ["image", "prune", "-f"], {
    env: environment,
    stdio: "inherit",
});

process.exit(verified.status ?? 1);
