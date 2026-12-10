/**
 * The idle tracker's port (STEPS.md 5.2, architecture section 4). Every piece of the app's own work
 * that runs on real time and that the tests must wait for holds a token while it runs: a worker job,
 * an awaited browser API (IndexedDB, image decoding, WebAssembly compilation, dynamic import), a
 * real-time motion, a frame being drawn. Waiting for S or for a server holds none.
 *
 * Production: tokens cost nothing and nobody reads them. e2e build: the tests' `idle()` waits until
 * no token is held and no timer is due.
 */

export interface Work {
  /** Starts a piece of work; the returned function ends it (calling it again does nothing). */
  begin(label: string): () => void;
  /** Holds a token while `promise` is pending and passes its outcome through. */
  track<T>(label: string, promise: Promise<T>): Promise<T>;
}

/** A Work that keeps no record: for production and for code that runs without the idle tracker. */
export const UNTRACKED_WORK: Work = Object.freeze({
  begin: () => () => undefined,
  track: <T>(_label: string, promise: Promise<T>) => promise,
});
