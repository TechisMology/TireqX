export interface ExternalChangeSource {
  /** Reads a number that changes whenever another process writes to the database. */
  getVersion: () => Promise<number>;
  /** Reloads data; resolves to `false` when it could not be applied yet and must be retried. */
  refresh: () => Promise<boolean>;
}

/**
 * Creates a check that refreshes data once per external database change.
 * The first check only records the current version. Failed or postponed refreshes are retried on the next check.
 * @param {ExternalChangeSource} source - Version reader and refresh callback.
 * @returns {() => Promise<void>} Check function that never rejects and ignores overlapping calls.
 */
export function createExternalChangeCheck(source: ExternalChangeSource): () => Promise<void> {
  let lastVersion: number | null = null;
  let running = false;

  return async () => {
    if (running) return;
    running = true;
    try {
      const version = await source.getVersion();
      if (lastVersion === null || (version !== lastVersion && (await source.refresh()))) {
        lastVersion = version;
      }
    } catch (err) {
      console.warn('Failed to sync external database changes:', err);
    } finally {
      running = false;
    }
  };
}
