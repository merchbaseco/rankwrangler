import { PgBoss } from 'pg-boss';
import { buildDatabaseUrl } from '@/config/database-url';
import {
    RECLASSIFY_MERCH_LISTINGS_JOB,
    type ReclassifyMerchListingsInput,
} from '@/jobs/reclassify-merch-listings-input';

const main = async () => {
    const args = process.argv.slice(2);
    const limitValue = readFlag(args, '--limit');
    const limit = limitValue === null ? null : Number.parseInt(limitValue, 10);
    if (limit !== null && !(limit > 0)) throw new Error('--limit must be a positive integer');
    const input: ReclassifyMerchListingsInput = {
        afterAsin: readFlag(args, '--after') ?? '',
        dryRun: args.includes('--dry-run'),
        remaining: limit,
        checked: 0,
        transitions: {},
    };

    const boss = new PgBoss({
        connectionString: buildDatabaseUrl(),
        schedule: false,
        supervise: false,
    });
    await boss.start();
    try {
        const id = await boss.send(RECLASSIFY_MERCH_LISTINGS_JOB, input, {
            singletonKey: RECLASSIFY_MERCH_LISTINGS_JOB,
        });
        console.log(
            id
                ? `[Reclassify] Queued ${input.dryRun ? 'dry run' : 'run'} ${id}: ${JSON.stringify(input)}`
                : '[Reclassify] A run is already queued; nothing sent'
        );
    } finally {
        await boss.stop();
    }
};

const readFlag = (args: string[], flag: string) => {
    const index = args.indexOf(flag);
    return index === -1 ? null : (args[index + 1] ?? null);
};

// WARNING: A top-level await here would block the lazy imports main needs from finishing evaluation.
main().then(
    () => process.exit(0),
    error => {
        console.error(error);
        process.exit(1);
    }
);
