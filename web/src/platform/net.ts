// The network (D5.1): one GET with `fetch`, on the main thread only (D5). The page sets no header
// of its own, so every request to another origin is a simple request (NETW-2, step 173).

import type { Instant } from '../core/types.ts';
import type { NetLogEntry } from '../testhook/contract.ts';
import { type Net, NetError, type NetResponse } from './types.ts';

export interface NetHost {
  fetch(url: string, init: RequestInit): Promise<Response>;
}

export interface NetOptions {
  readonly host: NetHost;
  now(): Instant;
  nextOrder(): number;
  /** The log of the hook (D5.3); null in use, where nothing is recorded. */
  readonly log: NetLogEntry[] | null;
  /** Called when a request has started or ended. */
  onChange?(): void;
}

export function createNet(o: NetOptions): Net {
  return {
    async get(url, opts = {}): Promise<NetResponse> {
      // A request that is cancelled before it starts is never sent: it gets no order and no log entry.
      if (opts.signal?.aborted) throw new NetError('aborted');
      const cache: RequestCache = opts.cache ?? 'default';
      const order = o.nextOrder();
      const entry: NetLogEntry | null = o.log
        ? { order, url, method: 'GET', cache, headers: {}, sentAt: o.now(), end: null }
        : null;
      if (entry) o.log?.push(entry);
      const end = (kind: 'answer' | 'failure' | 'cancellation', status?: number): void => {
        if (entry) entry.end = status === undefined ? { kind, at: o.now() } : { kind, at: o.now(), status };
        o.onChange?.();
      };
      o.onChange?.();
      try {
        const init: RequestInit = { method: 'GET', mode: 'cors', credentials: 'omit', cache };
        if (opts.signal) init.signal = opts.signal;
        const response = await o.host.fetch(url, init);
        opts.onProgress?.();
        const bytes = await readBody(response, opts.onProgress);
        const headers = response.headers;
        const status = response.status;
        end('answer', status);
        return { status, header: (name) => headers.get(name), bytes };
      } catch (error) {
        const aborted = opts.signal?.aborted === true || (error instanceof NetError && error.kind === 'aborted');
        end(aborted ? 'cancellation' : 'failure');
        if (error instanceof NetError) throw error;
        throw new NetError(aborted ? 'aborted' : 'network', error instanceof Error ? error.message : String(error));
      }
    },
  };
}

/** Reads the body part by part, so that each part counts as progress (NETW-6). */
async function readBody(response: Response, onProgress?: () => void): Promise<Uint8Array> {
  if (!response.body) return new Uint8Array(await response.arrayBuffer());
  const reader = response.body.getReader();
  const parts: Uint8Array[] = [];
  let length = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    parts.push(value);
    length += value.byteLength;
    onProgress?.();
  }
  if (parts.length === 1) return parts[0]!;
  const bytes = new Uint8Array(length);
  let at = 0;
  for (const part of parts) {
    bytes.set(part, at);
    at += part.byteLength;
  }
  return bytes;
}
