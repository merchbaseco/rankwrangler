import { readFileSync } from "node:fs";
import { join } from "node:path";

const repositoryRoot = process.cwd();
const schemaPath = join(repositoryRoot, ".env.schema");
const serverEnvPath = join(repositoryRoot, "apps/server/src/config/env.ts");
const composePath = join(repositoryRoot, "apps/server/compose.yml");
const caddyDockerfilePath = join(repositoryRoot, "apps/server/Dockerfile.caddy");
const serverDockerfilePath = join(repositoryRoot, "apps/server/Dockerfile");

const varlockBuiltins = new Set(["VARLOCK_ENV"]);

const postgresImageNames = new Set([
    "POSTGRES_DB",
    "POSTGRES_USER",
    "POSTGRES_PASSWORD",
]);

const itemPattern = /^([A-Z][A-Z0-9_]*)=/u;
const serverBlockPattern = /server:\s*\{([\s\S]*?)\n {4}\},/u;
const runtimeBlockPattern = /runtimeEnv:\s*\{([\s\S]*?)\n {4}\},/u;
const keyPattern = /^\s{8}([A-Z][A-Z0-9_]*):/gmu;
const argPattern = /^ARG\s+([A-Z][A-Z0-9_]*)/gmu;

interface SchemaItem {
    hasExplicitSensitivity: boolean;
    isInternal: boolean;
    isSensitive: boolean;
    name: string;
}

const readSchemaItems = (): SchemaItem[] => {
    const contents = readFileSync(schemaPath, "utf8");
    const dividerIndex = contents.indexOf("\n# ---");
    const body =
        dividerIndex === -1 ? contents : contents.slice(dividerIndex + 6);

    const items: SchemaItem[] = [];
    let decorators: string[] = [];

    for (const line of body.split("\n")) {
        if (line.startsWith("#")) {
            decorators.push(line);
            continue;
        }

        const match = itemPattern.exec(line);
        if (match) {
            const attached = decorators.join(" ");
            items.push({
                name: match[1],
                isInternal: attached.includes("@internal"),
                isSensitive: attached.includes("@sensitive"),
                hasExplicitSensitivity:
                    attached.includes("@sensitive") ||
                    attached.includes("@public"),
            });
        }

        decorators = [];
    }

    return items;
};

const readNamedBlock = (
    contents: string,
    pattern: RegExp,
    label: string
): string[] => {
    const block = pattern.exec(contents);
    if (!block) {
        console.error(`Could not find the \`${label}\` block in ${serverEnvPath}.`);
        process.exit(1);
    }

    return [...block[1].matchAll(keyPattern)].map((match) => match[1]);
};

const readComposeBlocks = (blockHeader: string, headerIndent: number) => {
    const lines = readFileSync(composePath, "utf8").split("\n");
    const names: string[] = [];
    let inside = false;

    for (const line of lines) {
        if (!inside) {
            if (
                line.trimEnd().endsWith(blockHeader) &&
                line.search(/\S/u) === headerIndent
            ) {
                inside = true;
            }
            continue;
        }

        if (line.trim() === "" || line.trimStart().startsWith("#")) {
            continue;
        }

        if (line.search(/\S/u) <= headerIndent) {
            inside = false;
            if (
                line.trimEnd().endsWith(blockHeader) &&
                line.search(/\S/u) === headerIndent
            ) {
                inside = true;
            }
            continue;
        }

        const match = /^\s*([A-Z][A-Z0-9_]*):/u.exec(line);
        if (match) {
            names.push(match[1]);
        }
    }

    return names;
};

const readDockerfileArgs = (path: string): string[] =>
    [...readFileSync(path, "utf8").matchAll(argPattern)].map((match) => match[1]);

const sorted = (names: Iterable<string>) => [...names].sort();

const schemaItems = readSchemaItems();
const deliverableNames = new Set(
    schemaItems
        .filter((item) => !(item.isInternal || varlockBuiltins.has(item.name)))
        .map((item) => item.name)
);
const sensitiveNames = new Set(
    schemaItems.filter((item) => item.isSensitive).map((item) => item.name)
);

const serverEnvContents = readFileSync(serverEnvPath, "utf8");
const declaredNames = readNamedBlock(
    serverEnvContents,
    serverBlockPattern,
    "server"
);
const runtimeNames = readNamedBlock(
    serverEnvContents,
    runtimeBlockPattern,
    "runtimeEnv"
);

const composeServerEnvNames = new Set(readComposeBlocks("environment:", 4));
const composeBuildArgNames = new Set(readComposeBlocks("args:", 6));
const caddyArgNames = new Set(readDockerfileArgs(caddyDockerfilePath));
const serverArgNames = new Set(readDockerfileArgs(serverDockerfilePath));

const issues: string[] = [];

for (const item of schemaItems) {
    if (!item.hasExplicitSensitivity) {
        issues.push(
            `${item.name} does not declare @sensitive or @public in .env.schema.`
        );
    }
}

for (const item of schemaItems) {
    if (item.name.startsWith("VITE_") && item.isSensitive) {
        issues.push(
            `${item.name} is @sensitive but VITE_ values are inlined into the public website bundle.`
        );
    }
}

for (const name of sorted(declaredNames)) {
    if (!runtimeNames.includes(name)) {
        issues.push(
            `${name} is declared in the server schema but missing from runtimeEnv in apps/server/src/config/env.ts.`
        );
    }
}

for (const name of sorted(runtimeNames)) {
    if (!declaredNames.includes(name)) {
        issues.push(
            `${name} appears in runtimeEnv but is not declared in the server schema in apps/server/src/config/env.ts.`
        );
    }
}

for (const name of sorted(new Set(declaredNames))) {
    if (!deliverableNames.has(name)) {
        issues.push(
            `${name} is read by the server but is not a deliverable .env.schema item.`
        );
    }

    if (!composeServerEnvNames.has(name)) {
        issues.push(
            `${name} is read by the server but is not delivered in the compose \`environment:\` block.`
        );
    }
}

for (const name of sorted(composeServerEnvNames)) {
    if (postgresImageNames.has(name)) {
        continue;
    }

    if (!declaredNames.includes(name)) {
        issues.push(
            `${name} is delivered by compose but is not read by the server in apps/server/src/config/env.ts.`
        );
    }
}

for (const name of sorted(composeBuildArgNames)) {
    if (!caddyArgNames.has(name)) {
        issues.push(
            `${name} is passed as a compose build argument but is not declared as an ARG in apps/server/Dockerfile.caddy (Docker would silently discard it).`
        );
    }

    if (!deliverableNames.has(name)) {
        issues.push(
            `${name} is passed as a compose build argument but is not a deliverable .env.schema item.`
        );
    }
}

for (const name of sorted(caddyArgNames)) {
    if (!composeBuildArgNames.has(name)) {
        issues.push(
            `${name} is declared as an ARG in apps/server/Dockerfile.caddy but is never passed by compose.`
        );
    }
}

for (const name of sorted(serverArgNames)) {
    if (schemaItems.some((item) => item.name === name) || composeBuildArgNames.has(name)) {
        issues.push(
            `${name} is a server image build argument in apps/server/Dockerfile; pass it with the deploy script's --build-arg, not .env.schema or compose \`args:\`.`
        );
    }
}

if (issues.length > 0) {
    console.error("Environment contract is out of sync:");
    for (const issue of issues) {
        console.error(`- ${issue}`);
    }
    process.exit(1);
}

console.log(
    `Environment contract is in sync (${deliverableNames.size} deliverable schema variables, ${declaredNames.length} read by the server, ${caddyArgNames.size} website build arguments, ${serverArgNames.size} server build arguments outside the schema and compose).`
);
