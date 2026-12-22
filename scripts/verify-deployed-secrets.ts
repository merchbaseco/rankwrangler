import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";

const containerName = "rankwrangler-server";

const imageProvidedNames = new Set([
    "PATH",
    "NODE_ENV",
    "NODE_VERSION",
    "YARN_VERSION",
    "HOSTNAME",
    "HOME",
    "TERM",
]);

const schema = readFileSync(".env.schema", "utf8");
const declared = new Set<string>();
const sensitive = new Set<string>();
const requiredInProduction = new Set<string>();

let decorators = "";
for (const line of schema.split("\n")) {
    if (line.startsWith("#")) {
        decorators += ` ${line}`;
        continue;
    }
    const item = /^([A-Z][A-Z0-9_]*)=/u.exec(line);
    if (item) {
        const name = item[1];
        const internal = decorators.includes("@internal");
        if (!internal) {
            declared.add(name);
            if (decorators.includes("@sensitive")) {
                sensitive.add(name);
                if (
                    / @required(\s|$)/u.test(decorators) ||
                    decorators.includes("@required=forEnv(production")
                ) {
                    requiredInProduction.add(name);
                }
            }
        }
    }
    decorators = "";
}

const inspected = spawnSync(
    "docker",
    ["inspect", containerName, "--format", "{{json .Config.Env}}"],
    { encoding: "utf8", env: process.env }
);

if (inspected.status !== 0) {
    console.error(`Unable to inspect the ${containerName} container.`);
    console.error(inspected.stderr ?? "");
    process.exit(1);
}

// WARNING: keep JSON: line-splitting turns a multi-line value (a PEM key) into bogus names and fails the guard
let entries: string[];
try {
    entries = JSON.parse(inspected.stdout ?? "[]");
} catch {
    console.error(`Could not parse the environment of ${containerName}.`);
    process.exit(1);
}

// WARNING: entries hold secret values; drop everything from the first `=` and only ever print names
const deliveredNames = entries
    .map((entry) => entry.slice(0, entry.indexOf("=")))
    .filter((name) => name.length > 0 && !imageProvidedNames.has(name));

const failures: string[] = [];

for (const name of deliveredNames) {
    if (!declared.has(name)) {
        failures.push(
            `Delivered variable ${name} is not a deliverable .env.schema item (stale name?).`
        );
    }
}

for (const name of [...requiredInProduction].sort()) {
    if (!deliveredNames.includes(name)) {
        failures.push(
            `Production-required sensitive item ${name} never reached the container.`
        );
    }
}

if (failures.length > 0) {
    for (const failure of failures) {
        console.error(failure);
    }
    process.exit(1);
}

const deliveredSensitive = deliveredNames.filter((name) =>
    sensitive.has(name)
).length;

console.log(
    `Delivered environment matches the schema: ${deliveredNames.length} variables in ${containerName} (${deliveredSensitive} sensitive, ${requiredInProduction.size} production-required verified).`
);
