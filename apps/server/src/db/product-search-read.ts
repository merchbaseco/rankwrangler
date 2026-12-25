import { TRPCError } from '@trpc/server';
import { sql } from 'drizzle-orm';
import { db } from './index';

interface Waiter {
    owner: string;
    start: () => void;
}

const busy = () =>
    new TRPCError({
        code: 'SERVICE_UNAVAILABLE',
        message: 'Product search is busy. Retry shortly.',
    });

export const createSearchQueue = (waitMs = 1000) => {
    const queue: Waiter[] = [];
    const active = new Map<string, number>();
    let running = 0;

    const acquire = async (owner: string) => {
        if (running >= 2) {
            if (queue.length >= 6 || queue.filter(entry => entry.owner === owner).length >= 3)
                throw busy();
            await new Promise<void>((resolve, reject) => {
                const entry = {
                    owner,
                    start: () => {
                        clearTimeout(timer);
                        resolve();
                    },
                };
                const timer = setTimeout(() => {
                    queue.splice(queue.indexOf(entry), 1);
                    reject(busy());
                }, waitMs);
                queue.push(entry);
            });
        } else {
            running++;
        }
        active.set(owner, (active.get(owner) ?? 0) + 1);
    };

    return async <T>(owner: string, work: () => Promise<T>) => {
        await acquire(owner);
        try {
            return await work();
        } finally {
            if (active.get(owner) === 1) active.delete(owner);
            else active.set(owner, 1);
            const next = queue.findIndex(entry => !active.has(entry.owner));
            const waiting = queue.splice(Math.max(0, next), 1)[0];
            if (waiting) waiting.start();
            else running--;
        }
    };
};

// WARNING: leave the third interactive connection free for authentication and small reads.
const schedule = createSearchQueue();
type SearchReader = Pick<typeof db, 'select' | 'execute'>;

export const runSearchRead = async <T>(owner: string, work: (tx: SearchReader) => Promise<T>) =>
    schedule(owner, async () => {
        try {
            return await db.transaction(async tx => {
                await tx.execute(sql`set local statement_timeout = '10s'`);
                return await work(tx);
            });
        } catch (error) {
            let cause = error;
            while (cause instanceof Error && cause.cause) cause = cause.cause;
            if (cause && typeof cause === 'object' && 'code' in cause && cause.code === '57014')
                throw busy();
            throw error;
        }
    });
