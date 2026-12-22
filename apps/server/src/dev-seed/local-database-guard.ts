const LOOPBACK_HOSTNAMES = new Set(['127.0.0.1', '::1', 'localhost']);
const IPV6_BRACKETS = /^\[|\]$/gu;

export interface SeedDatabaseTarget {
    readonly database: string;
    readonly host: string;
    readonly port: string;
}

export class SeedTargetRefusedError extends Error {
    constructor(reason: string, target: string) {
        super(
            [
                'Refusing to seed: the dev seed only runs against a local database.',
                `Reason: ${reason}`,
                `Target: ${target}`,
                'RANKWRANGLER_DATABASE_HOST must be 127.0.0.1, ::1, or localhost.',
                'There is no override flag. Start a local PostgreSQL and point the run at it:',
                '  bun run --filter @rankwrangler/server exec docker compose -f compose.yml up -d postgres',
            ].join('\n')
        );
        this.name = 'SeedTargetRefusedError';
    }
}

export const assertLocalSeedTarget = (input: {
    readonly host: string | undefined;
    readonly port: number | string | undefined;
    readonly database: string | undefined;
    readonly nodeEnv?: string;
}): SeedDatabaseTarget => {
    const target: SeedDatabaseTarget = {
        database: input.database?.trim() || '(none)',
        host: normalizeHost(input.host),
        port: String(input.port ?? '').trim() || '5432',
    };

    if (input.nodeEnv === 'production') {
        throw new SeedTargetRefusedError('NODE_ENV is production', describeTarget(target));
    }

    if (target.host === '') {
        throw new SeedTargetRefusedError(
            'RANKWRANGLER_DATABASE_HOST is unset',
            describeTarget(target)
        );
    }

    if (!LOOPBACK_HOSTNAMES.has(target.host)) {
        throw new SeedTargetRefusedError(
            `database host ${target.host} is not loopback`,
            describeTarget(target)
        );
    }

    return target;
};

export const describeTarget = (target: SeedDatabaseTarget) =>
    `${target.host}:${target.port}/${target.database}`;

const normalizeHost = (host: string | undefined) =>
    (host ?? '').trim().replace(IPV6_BRACKETS, '').toLowerCase();
