import { describe, expect, it } from 'bun:test';
import { createSearchQueue } from './product-search-read';

describe('search bursts', () => {
    it('runs two reads, bounds a single caller and gives another caller the next slot', async () => {
        const run = createSearchQueue();
        let finish = () => {};
        const gate = new Promise<void>(resolve => {
            finish = resolve;
        });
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
        let finish = () => {};
        const gate = new Promise<void>(resolve => {
            finish = resolve;
        });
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
