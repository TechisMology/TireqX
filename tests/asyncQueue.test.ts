import { describe, expect, test } from 'bun:test';
import { createSerialQueue } from '../src/lib/utils/asyncQueue';

describe('createSerialQueue', () => {
  test('executes concurrent tasks strictly one at a time in FIFO order', async () => {
    const queue = createSerialQueue();
    const events: string[] = [];
    let running = 0;
    let maxConcurrent = 0;

    const makeTask = (label: string, delayMs: number) => () =>
      new Promise<string>((resolve) => {
        running += 1;
        maxConcurrent = Math.max(maxConcurrent, running);
        events.push(`start:${label}`);
        setTimeout(() => {
          events.push(`end:${label}`);
          running -= 1;
          resolve(label);
        }, delayMs);
      });

    const results = await Promise.all([
      queue.enqueue(makeTask('first', 25)),
      queue.enqueue(makeTask('second', 5)),
      queue.enqueue(makeTask('third', 10))
    ]);

    expect(results).toEqual(['first', 'second', 'third']);
    expect(maxConcurrent).toBe(1);
    expect(events).toEqual([
      'start:first',
      'end:first',
      'start:second',
      'end:second',
      'start:third',
      'end:third'
    ]);
  });

  test('continues running queued tasks after an earlier task rejects', async () => {
    const queue = createSerialQueue();

    const first = queue.enqueue(async () => {
      throw new Error('boom');
    });
    const second = queue.enqueue(async () => 'recovered');

    await expect(first).rejects.toThrow('boom');
    await expect(second).resolves.toBe('recovered');
  });
});
