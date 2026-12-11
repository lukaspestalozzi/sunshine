/**
 * The boundary of the app's HTTP code (STEPS.md 4.2, architecture section 4): the one call by which
 * the network service reaches the browser. Limits, windows, pauses, timeouts, retries and caches of
 * the app run above it, in both builds; the e2e build answers below it from the simulated servers
 * and the simulated HTTP cache.
 */

/**
 * The options of every request (NET-2, STORE-6): CORS without credentials, the browser's HTTP cache
 * in its default mode (no cache busting, nothing skipped), no headers of the app's own (no
 * preflight) and no referrer policy (the browser sends `Referer` and `Origin` with the site's
 * origin).
 */
export const FETCH_INIT = Object.freeze({
  method: 'GET',
  mode: 'cors',
  credentials: 'omit',
  cache: 'default',
  redirect: 'follow',
} as const satisfies RequestInit);

export interface TransportRequest {
  /** An https address on one of the servers of NET-3 (the network service checks it). */
  readonly url: string;
}

export interface TransportAnswer {
  readonly status: number;
  /** The response headers that the page may read (CORS), names in lower case. */
  readonly headers: ReadonlyMap<string, string>;
  readonly body: ReadableStream<Uint8Array> | null;
}

/** The request failed without an answer: offline, no connection, a reset (NET-9 "network error"). */
export class TransportError extends Error {
  override readonly name = 'TransportError';
}

export interface HttpTransport {
  /**
   * Hands the request to the browser. Resolves when the answer's headers have arrived; rejects with
   * a TransportError on a network error, or with `signal.reason` once `signal` is aborted (also
   * while the body is being read).
   */
  send(request: TransportRequest, signal: AbortSignal): Promise<TransportAnswer>;
}

/** The abort reason with which the network service ends a request at its own timeout (NET-6). */
export function timeoutReason(): DOMException {
  return new DOMException('no answer within the timeout of NET-6', 'TimeoutError');
}

/** Whether an abort reason is the network service's timeout rather than a cancellation. */
export function isTimeoutReason(reason: unknown): boolean {
  return reason instanceof DOMException && reason.name === 'TimeoutError';
}
