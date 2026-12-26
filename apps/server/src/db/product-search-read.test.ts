import { describe, expect, it } from 'bun:test';
import { createSearchQueue } from './product-search-read';

const blockRead = () => {
    let finish = () => {};
    const gate = new Promise<void>(resolve => {
        finish = resolve;
    });
    return { gate, finish };
};

describe('search bursts', () => {
    it('runs a page alongside one aggregate and reserves the next slot for waiting pages', async () => {
        const run = createSearchQueue();
        const starts: string[] = [];
        const { gate, finish } = blockRead();
        const start = async (name: string) => {
            starts.push(name);
            await gate;
        };
        const facets = run('a', () => start('facets'), 'aggregate');
        const chart = run('a', () => start('chart'), 'aggregate');
        const page = run('b', () => start('page'));
        const other = run('c', () => start('other'));
        await Promise.resolve();
        expect(starts).toEqual(['facets', 'page']);
        finish();
        await Promise.all([facets, chart, page, other]);
        expect(starts).toEqual(['facets', 'page', 'other', 'chart']);
    });

    it('leaves room for a new page when only aggregate work is waiting', async () => {
        const run = createSearchQueue();
        const { gate, finish } = blockRead();
        const first = run('a', () => gate, 'aggregate');
        let started = false;
        const second = run(
            'b',
            async () => {
                started = true;
            },
            'aggregate'
        );
        await run('a', async () => 1);
        await run('b', async () => 2);
        expect(started).toBe(false);
        finish();
        await Promise.all([first, second]);
        expect(started).toBe(true);
    });

    it('keeps room for queued pages during an aggregate burst', async () => {
        const run = createSearchQueue();
        const { gate, finish } = blockRead();
        const aggregate = (owner: string) => run(owner, () => gate, 'aggregate');
        const pending = [aggregate('a'), aggregate('a'), aggregate('a')];
        await expect(aggregate('a')).rejects.toMatchObject({ code: 'SERVICE_UNAVAILABLE' });
        pending.push(aggregate('b'), aggregate('b'));
        await expect(aggregate('c')).rejects.toMatchObject({ code: 'SERVICE_UNAVAILABLE' });
        pending.push(
            run('c', () => gate),
            run('a', () => gate),
            run('b', () => gate)
        );
        await expect(run('d', () => gate)).rejects.toMatchObject({ code: 'SERVICE_UNAVAILABLE' });
        finish();
        await Promise.all(pending);
    });

    it('lets a chart wait for counts while blocked pages still expire promptly', async () => {
        const run = createSearchQueue(1, 1000);
        const { gate, finish } = blockRead();
        const counts = run('a', () => gate, 'aggregate');
        const page = run('a', () => gate);
        const chart = run('a', async () => 'ready', 'aggregate');
        await expect(run('b', async () => 'late')).rejects.toMatchObject({
            code: 'SERVICE_UNAVAILABLE',
        });
        finish();
        await Promise.all([counts, page]);
        expect(await chart).toBe('ready');
    });

    it('expires blocked aggregates and releases their slot on failure', async () => {
        const run = createSearchQueue(1000, 1);
        const { gate, finish } = blockRead();
        const running = run(
            'a',
            async () => {
                await gate;
                throw new Error('query failed');
            },
            'aggregate'
        );
        let started = false;
        await expect(
            run(
                'b',
                async () => {
                    started = true;
                },
                'aggregate'
            )
        ).rejects.toMatchObject({ code: 'SERVICE_UNAVAILABLE' });
        finish();
        await expect(running).rejects.toThrow('query failed');
        expect(await run('c', async () => 42, 'aggregate')).toBe(42);
        expect(started).toBe(false);
    });

    it('runs two reads, bounds a single caller and gives another caller the next slot', async () => {
        const run = createSearchQueue();
        const { gate, finish } = blockRead();
        const starts: string[] = [];
        const search = (owner: string) =>
            run(owner, async () => {
                starts.push(owner);
                await gate;
            });
        const burst = Array.from({ length: 5 }, () => search('first'));
        const other = search('second');
        await expect(search('first')).rejects.toMatchObject({ code: 'SERVICE_UNAVAILABLE' });
        expect(starts).toEqual(['first', 'first']);
        finish();
        await Promise.all([...burst, other]);
        expect(starts[2]).toBe('second');
    });

    it('expires queued work without executing it and returns slots on error', async () => {
        const run = createSearchQueue(1);
        const { gate, finish } = blockRead();
        const running = [run('a', () => gate), run('b', () => gate)];
        let started = false;
        await expect(
            run('c', async () => {
                started = true;
            })
        ).rejects.toMatchObject({ code: 'SERVICE_UNAVAILABLE' });
        finish();
        await Promise.all(running);
        await expect(
            run('d', async () => {
                throw new Error('query failed');
            })
        ).rejects.toThrow('query failed');
        expect(await run('e', async () => 42)).toBe(42);
        expect(started).toBe(false);
    });
});
