import { TRPCError } from '@trpc/server';
import { sql } from 'drizzle-orm';
import { db } from './index';

type ReadKind = 'grid' | 'aggregate';

interface Waiter {
    kind: ReadKind;
    owner: string;
    start: () => void;
}

const busy = () =>
    new TRPCError({
        code: 'SERVICE_UNAVAILABLE',
        message: 'Product search is busy. Retry shortly.',
    });

export const createSearchQueue = (waitMs = 1000, aggregateWaitMs = 5000) => {
    const queue: Waiter[] = [];
    const active = new Map<string, number>();
    let running = 0;
    let aggregating = false;

    const available = (kind: ReadKind) => running < 2 && (kind === 'grid' || !aggregating);
    const reserve = (owner: string, kind: ReadKind) => {
        running++;
        if (kind === 'aggregate') aggregating = true;
        active.set(owner, (active.get(owner) ?? 0) + 1);
    };

    const acquire = async (owner: string, kind: ReadKind) => {
        if (available(kind)) return reserve(owner, kind);
        const own = queue.filter(entry => entry.owner === owner);
        if (queue.length >= 6 || own.length >= 3) throw busy();
        if (kind === 'aggregate' && (queue.length >= 4 || own.length >= 2)) throw busy();
        await new Promise<void>((resolve, reject) => {
            const entry = {
                owner,
                kind,
                start: () => {
                    clearTimeout(timer);
                    reserve(owner, kind);
                    resolve();
                },
            };
            const timer = setTimeout(
                () => {
                    queue.splice(queue.indexOf(entry), 1);
                    reject(busy());
                },
                kind === 'aggregate' ? aggregateWaitMs : waitMs
            );
            queue.push(entry);
        });
    };

    return async <T>(owner: string, work: () => Promise<T>, kind: ReadKind = 'grid') => {
        await acquire(owner, kind);
        try {
            return await work();
        } finally {
            if (active.get(owner) === 1) active.delete(owner);
            else active.set(owner, 1);
            running--;
            if (kind === 'aggregate') aggregating = false;
            const eligible = queue.filter(entry => available(entry.kind));
            const pages = eligible.filter(entry => entry.kind === 'grid');
            const candidates = pages.length ? pages : eligible;
            const next = candidates.find(entry => !active.has(entry.owner)) ?? candidates[0];
            if (next) {
                queue.splice(queue.indexOf(next), 1);
                next.start();
            }
        }
    };
};

// WARNING: leave the third interactive connection free for authentication and small reads.
const schedule = createSearchQueue();
type SearchReader = Pick<typeof db, 'select' | 'execute'>;
type SearchPlan = ReadKind | 'rankedTitle' | 'exactTitle';

const searchSettings = (plan: SearchPlan) => {
    // WARNING: GIN pending lists can make Postgres prefer millions of full-title hits to the small rank indexes.
    if (plan === 'rankedTitle') return sql`, set_config('cpu_index_tuple_cost', '0.1', true)`;
    // WARNING: The 2,000 history IDs look like ten to the planner. Bitmap scans can prefetch their scattered heap pages.
    if (plan === 'exactTitle') return sql`, set_config('enable_indexscan', 'off', true)`;
    return sql``;
};

export const runSearchRead = async <T>(
    owner: string,
    work: (tx: SearchReader) => Promise<T>,
    kind: SearchPlan = 'grid'
) =>
    schedule(
        owner,
        async () => {
            try {
                return await db.transaction(async tx => {
                    // WARNING: Drizzle queries are lazy. Start the settings first so postgres.js pipelines the read behind them on this transaction.
                    const settings = tx
                        .execute(sql`select set_config('statement_timeout', '10s', true)${searchSettings(kind)}`)
                        .execute();
                    const [, result] = await Promise.all([settings, Promise.resolve().then(() => work(tx))]);
                    return result;
                });
            } catch (error) {
                let cause = error;
                while (cause instanceof Error && cause.cause) cause = cause.cause;
                if (cause && typeof cause === 'object' && 'code' in cause && cause.code === '57014')
                    throw busy();
                throw error;
            }
        },
        kind === 'exactTitle' || kind === 'aggregate' ? 'aggregate' : 'grid'
    );
