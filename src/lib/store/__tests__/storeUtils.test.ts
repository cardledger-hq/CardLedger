import { describe, it, expect, vi } from 'vitest';
import { dropOutboxMutation, flushOutbox, revertEntities } from '../storeUtils';

interface Row {
    id: string;
    value: number;
}

interface Queued {
    id: string;
}

function rows(...specs: Array<[string, number]>): Row[] {
    return specs.map(([id, value]) => ({ id, value }));
}

describe('revertEntities', () => {
    it('restores only touched ids from the pre-mutation snapshot', () => {
        const previous = rows(['a', 1], ['b', 2]);
        const current = rows(['a', 10], ['b', 20], ['c', 30]);

        const next = revertEntities(current, previous, ['a']);

        expect(next).toEqual(rows(['a', 1], ['b', 20], ['c', 30]));
    });

    it('removes rows the failed mutation created (absent from the snapshot)', () => {
        const previous = rows(['a', 1]);
        const current = rows(['a', 1], ['new', 99]);

        const next = revertEntities(current, previous, ['new']);

        expect(next).toEqual(rows(['a', 1]));
    });

    it('leaves concurrent edits to other rows untouched (B2)', () => {
        const previous = rows(['a', 1], ['b', 2]);
        // 'b' was edited by a later successful mutation while 'a' was in flight
        const current = rows(['a', 10], ['b', 200]);

        const next = revertEntities(current, previous, ['a']);

        expect(next.find((r) => r.id === 'b')?.value).toBe(200);
    });
});

describe('dropOutboxMutation', () => {
    it('removes one mutation without touching the rest', () => {
        const m1: Queued = { id: '1' };
        const m2: Queued = { id: '2' };
        const next = dropOutboxMutation({ offline_mutations: [m1, m2] }, m1);
        expect(next.offline_mutations).toEqual([m2]);
    });

    it('preserves mutations added after it was enqueued (B3)', () => {
        const m1: Queued = { id: '1' };
        const late: Queued = { id: 'late' };
        // live queue already contains `late` when the flush drops `m1`
        const next = dropOutboxMutation({ offline_mutations: [m1, late] }, m1);
        expect(next.offline_mutations).toEqual([late]);
    });
});

describe('flushOutbox', () => {
    it('drops settled mutations and reports no pull', async () => {
        const m1: Queued = { id: '1' };
        const m2: Queued = { id: '2' };
        let queue = [m1, m2];
        const replay = vi.fn(async () => 'done' as const);

        const report = await flushOutbox(
            () => ({ offline_mutations: queue }),
            (partial) => {
                queue = partial.offline_mutations ?? queue;
            },
            replay
        );

        expect(report.needsPull).toBe(false);
        expect(queue).toEqual([]);
        expect(replay).toHaveBeenCalledTimes(2);
    });

    it('keeps the pending mutation and stops the flush on network errors', async () => {
        const networkError = Object.assign(new Error('fetch failed'), {});
        const m1: Queued = { id: '1' };
        const m2: Queued = { id: '2' };
        let queue = [m1, m2];
        const replay = vi
            .fn()
            .mockRejectedValueOnce(networkError)
            .mockResolvedValueOnce('done');

        const report = await flushOutbox(
            () => ({ offline_mutations: queue }),
            (partial) => {
                queue = partial.offline_mutations ?? queue;
            },
            replay
        );

        // First mutation failed with a network error: it stays queued and the
        // second one must not be attempted out of order.
        expect(queue).toEqual([m1, m2]);
        expect(replay).toHaveBeenCalledTimes(1);
        expect(report.needsPull).toBe(false);
    });

    it('drops permanent rejections, marks needsPull, and notifies the caller (B9/B4)', async () => {
        const logicError = Object.assign(new Error('Bad Request'), {
            data: { code: 'BAD_REQUEST', httpStatus: 400 }
        });
        const m1: Queued = { id: '1' };
        const m2: Queued = { id: '2' };
        let queue = [m1, m2];
        const dropped: Queued[] = [];

        const report = await flushOutbox(
            () => ({ offline_mutations: queue }),
            (partial) => {
                queue = partial.offline_mutations ?? queue;
            },
            async (mutation) => {
                if (mutation.id === '1') throw logicError;
                return 'done';
            },
            (mutation) => dropped.push(mutation)
        );

        expect(queue).toEqual([]);
        expect(dropped).toEqual([m1]);
        expect(report.needsPull).toBe(true);
    });

    it('does not clobber a mutation enqueued while a replay was awaiting (B3)', async () => {
        const m1: Queued = { id: '1' };
        const m2: Queued = { id: '2' };
        const late: Queued = { id: 'late' };
        let queue = [m1, m2];

        await flushOutbox(
            () => ({ offline_mutations: queue }),
            (partial) => {
                queue = partial.offline_mutations ?? queue;
            },
            async (mutation) => {
                if (mutation.id === '1') {
                    // Simulate a concurrent offline mutation landing in the
                    // live queue while this replay is on the wire.
                    queue = [...queue, late];
                }
                return 'done';
            }
        );

        expect(queue).toEqual([late]);
    });

    it('reports ignored writes as needsPull', async () => {
        const m1: Queued = { id: '1' };
        let queue = [m1];

        const report = await flushOutbox(
            () => ({ offline_mutations: queue }),
            (partial) => {
                queue = partial.offline_mutations ?? queue;
            },
            async () => 'ignored'
        );

        expect(report.needsPull).toBe(true);
        expect(queue).toEqual([]);
    });
});
