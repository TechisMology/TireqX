/**
 * Serial async task queue that guarantees enqueued tasks run strictly one at a time in FIFO order.
 */
export interface SerialQueue {
  /**
   * Enqueues an async task to run after all previously enqueued tasks have settled.
   * @template T
   * @param {() => Promise<T>} task - Async callback to execute exclusively.
   * @returns {Promise<T>} Promise resolving or rejecting with the task's own outcome.
   */
  enqueue<T>(task: () => Promise<T>): Promise<T>;
}

/**
 * Creates a FIFO serial queue so concurrent callers (such as parallel bridged MCP `send_request`
 * calls) never race over shared UI state like `activeTab`.
 * @returns {SerialQueue} Queue instance whose `enqueue` method serializes execution.
 */
export function createSerialQueue(): SerialQueue {
  let tail: Promise<unknown> = Promise.resolve();

  return {
    enqueue<T>(task: () => Promise<T>): Promise<T> {
      const next = tail.then(task, task);
      // Keep the internal tail settled even if `task` rejects so subsequent items still run.
      tail = next.then(
        () => undefined,
        () => undefined
      );
      return next;
    }
  };
}
