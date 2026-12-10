/**
 * The e2e transport (architecture section 4, STEPS.md 4.2): below the app's network service, the
 * browser's HTTP cache and the three simulated servers answer on S, and every request that reaches
 * a server is logged with the model of its request on the wire. The page reads only the headers
 * that CORS lets it read (NET-11, web).
 */
import type {
  Connectivity,
  Host,
  HttpCacheEntry,
  LoggedRequest,
  TileBody,
  TileBodyRequest,
} from '../../src/e2e/test-api';
import { HOSTS } from '../../src/e2e/test-api';
import type { HttpTransport, TransportAnswer, TransportRequest } from '../../src/ports/transport';
import { FETCH_INIT, TransportError, isTimeoutReason } from '../../src/ports/transport';
import type { HttpCache, ResponseHeaders } from './http-cache';
import { conditionalHeaders, isFresh, isStorable } from './http-cache';
import type { WorkTracker } from './idle';
import type { SimRequest } from './rules';
import { targetOf } from './rules';
import type { SimClock } from './sim-clock';
import type { BodySource, ServerAnswer, ServerDecision, SimServers } from './sim-servers';
import { wireRequest } from './wire';

/** CORS-safelisted response headers: the page reads these and those the answer exposes. */
const SAFELISTED_RESPONSE_HEADERS = [
  'cache-control',
  'content-language',
  'content-length',
  'content-type',
  'expires',
  'last-modified',
  'pragma',
];

export interface TransportDeps {
  readonly clock: SimClock;
  readonly work: WorkTracker;
  readonly servers: SimServers;
  readonly cache: HttpCache;
  readonly launch: number;
  connectivity(): Connectivity;
  /** The page's address and its referrer policy ('' for the default), for the wire model. */
  pageUrl(): string;
  referrerPolicy(): string;
  /** TILE_BODY_BINDING. */
  tileBody(request: TileBodyRequest): Promise<TileBody>;
}

interface Pending {
  readonly entry: LoggedRequest;
  readonly request: SimRequest;
  readonly conditional: Readonly<Record<string, string>>;
  readonly resolve: (answer: TransportAnswer) => void;
  readonly reject: (reason: unknown) => void;
  timer: number | null;
  done: boolean;
}

interface Made {
  readonly status: number;
  readonly contentType: string;
  readonly bytes: Uint8Array;
}

export class SimTransport implements HttpTransport {
  readonly log: LoggedRequest[] = [];
  readonly violations: string[] = [];
  private readonly held: Pending[] = [];
  private readonly bodies = new Map<string, Promise<TileBody>>();

  constructor(private readonly deps: TransportDeps) {}

  send(request: TransportRequest, signal: AbortSignal): Promise<TransportAnswer> {
    const { clock, servers, cache } = this.deps;
    const now = clock.now();
    const host = hostOf(request.url);
    if (host === null) {
      this.violations.push(`a request to another host than the three servers: ${request.url}`);
      this.logEntry(request.url, 'other', {}).end = { at: now, outcome: 'failed' };
      return Promise.reject(new TransportError(`refused: ${request.url}`));
    }

    // A fresh answer in the browser's cache answers at once, without a request (also offline).
    const cached = cache.get(request.url);
    if (cached !== undefined && isFresh(cached, now)) return this.fromCache(cached);
    const conditional = cached === undefined ? {} : conditionalHeaders(cached);

    const entry = this.logEntry(request.url, host, conditional);
    const connectivity = this.deps.connectivity();
    if (connectivity !== 'online') {
      entry.end = { at: now, outcome: connectivity === 'offline' ? 'offline' : 'failed' };
      return Promise.reject(new TransportError(connectivity));
    }
    const target = targetOf(request.url, host);
    const simRequest: SimRequest = {
      url: request.url,
      host,
      target,
      claimed: servers.rules.claim({ host, target }),
    };
    return new Promise<TransportAnswer>((resolve, reject) => {
      const pending: Pending = { entry, request: simRequest, conditional, resolve, reject, timer: null, done: false };
      if (signal.aborted) {
        this.abort(pending, signal.reason);
        return;
      }
      signal.addEventListener('abort', () => this.abort(pending, signal.reason), { once: true });
      this.handle(pending, servers.decide(simRequest, conditional));
    });
  }

  /** Step 13: answers the held requests of the host now, by their other rules. */
  answerHeld(host: Host): void {
    for (const pending of this.held.filter((p) => p.request.host === host)) {
      this.held.splice(this.held.indexOf(pending), 1);
      this.handle(pending, this.deps.servers.decide(pending.request, pending.conditional, true));
    }
  }

  private logEntry(url: string, host: Host | 'other', conditional: Readonly<Record<string, string>>): LoggedRequest {
    const init: Record<string, string> = {};
    for (const [name, value] of Object.entries(FETCH_INIT)) init[name] = String(value);
    const entry: LoggedRequest = {
      seq: this.log.length + 1,
      launch: this.deps.launch,
      sentAt: this.deps.clock.now(),
      host,
      url,
      method: FETCH_INIT.method,
      body: null,
      appHeaders: {},
      init,
      wire: wireRequest({
        url,
        pageUrl: this.deps.pageUrl(),
        method: FETCH_INIT.method,
        mode: FETCH_INIT.mode,
        cache: FETCH_INIT.cache,
        referrerPolicy: this.deps.referrerPolicy(),
        appHeaders: {},
        conditional,
      }),
      inProgressAtSend: 0,
      end: null,
    };
    this.log.push(entry);
    entry.inProgressAtSend = this.log.filter((e) => e.host === host && e.end === null).length;
    return entry;
  }

  private handle(pending: Pending, decision: ServerDecision): void {
    const { clock } = this.deps;
    if (decision.kind === 'held') {
      this.held.push(pending);
      return;
    }
    const act =
      decision.kind === 'network-error' ? () => this.fail(pending) : () => void this.deliver(pending, decision.answer);
    if (decision.delayMs > 0) {
      pending.timer = clock.setTimeout(() => {
        pending.timer = null;
        act();
      }, decision.delayMs);
    } else {
      act();
    }
  }

  private fail(pending: Pending): void {
    if (pending.done) return;
    pending.done = true;
    pending.entry.end = { at: this.deps.clock.now(), outcome: 'failed' };
    pending.reject(new TransportError('network error'));
  }

  private abort(pending: Pending, reason: unknown): void {
    if (pending.done) return;
    pending.done = true;
    if (pending.timer !== null) this.deps.clock.clearTimeout(pending.timer);
    const i = this.held.indexOf(pending);
    if (i >= 0) this.held.splice(i, 1);
    pending.entry.end = { at: this.deps.clock.now(), outcome: isTimeoutReason(reason) ? 'failed' : 'cancelled' };
    pending.reject(reason);
  }

  private async deliver(pending: Pending, answer: ServerAnswer): Promise<void> {
    const { clock, cache, work } = this.deps;
    const end = work.begin(`sim server: answering ${pending.request.url}`);
    try {
      let status = answer.status;
      let headers: ResponseHeaders = answer.headers;
      let body: Uint8Array = new Uint8Array(0);
      let source: BodySource | null = answer.body;
      if (source !== null) {
        if ('tile' in source) source = { tile: { ...source.tile, terrain: this.deps.servers.terrain } };
        const made = await this.make(source);
        if (made.status === 200) {
          body = made.bytes;
          if (made.contentType !== '') headers = { ...headers, 'content-type': made.contentType };
        } else {
          // A pinned tile that is not published, or terrain without heights (STEPS.md 4.3).
          status = made.status;
          headers = { 'access-control-allow-origin': '*' };
          source = null;
        }
      }
      if (pending.done) return;
      pending.done = true;
      const now = clock.now();
      pending.entry.end = { at: now, outcome: 'answered', status };

      let pageStatus = status;
      let pageHeaders = headers;
      let pageBody: Uint8Array = body;
      const revalidated = status === 304 && Object.keys(pending.conditional).length > 0;
      const refreshed = revalidated ? cache.refresh(pending.request.url, headers, now) : undefined;
      if (refreshed !== undefined) {
        const made = await this.make(refreshed.body);
        pageStatus = refreshed.status;
        pageHeaders = refreshed.headers;
        pageBody = made.bytes;
      } else if (source !== null && isStorable(status, headers)) {
        cache.put({ url: pending.request.url, receivedAt: now, status, headers, body: source });
      }
      pending.resolve({ status: pageStatus, headers: readable(pageHeaders), body: streamOf(pageBody) });
    } catch (error) {
      if (!pending.done) {
        pending.done = true;
        pending.entry.end = { at: clock.now(), outcome: 'failed' };
        pending.reject(error);
      }
    } finally {
      end();
    }
  }

  private async fromCache(entry: HttpCacheEntry): Promise<TransportAnswer> {
    const end = this.deps.work.begin(`browser cache: ${entry.url}`);
    try {
      const made = await this.make(entry.body);
      return { status: entry.status, headers: readable(entry.headers), body: streamOf(made.bytes) };
    } finally {
      end();
    }
  }

  private async make(source: BodySource | HttpCacheEntry['body']): Promise<Made> {
    if ('text' in source) {
      return { status: 200, contentType: '', bytes: new TextEncoder().encode(source.text) };
    }
    const id = JSON.stringify(source.tile);
    let body = this.bodies.get(id);
    if (body === undefined) {
      body = this.deps.tileBody(source.tile);
      this.bodies.set(id, body);
      // Bodies are kept for the page load; the definitions cache the encodings themselves.
      if (this.bodies.size > 512) this.bodies.delete(this.bodies.keys().next().value as string);
    }
    const tile = await body;
    return { status: tile.status, contentType: tile.contentType, bytes: fromBase64(tile.bodyBase64) };
  }
}

function hostOf(url: string): Host | null {
  try {
    const parsed = new URL(url);
    const host = parsed.hostname as Host;
    return parsed.protocol === 'https:' && parsed.port === '' && HOSTS.includes(host) ? host : null;
  } catch {
    return null;
  }
}

/** The headers that CORS lets the page read: the safelisted ones and those the answer exposes. */
function readable(headers: ResponseHeaders): Map<string, string> {
  const exposed = new Set(
    (headers['access-control-expose-headers'] ?? '')
      .split(',')
      .map((n) => n.trim().toLowerCase())
      .filter((n) => n !== ''),
  );
  const result = new Map<string, string>();
  for (const [name, value] of Object.entries(headers)) {
    const lower = name.toLowerCase();
    if (SAFELISTED_RESPONSE_HEADERS.includes(lower) || exposed.has(lower) || exposed.has('*')) {
      result.set(lower, value);
    }
  }
  return result;
}

function streamOf(bytes: Uint8Array): ReadableStream<Uint8Array> {
  return new ReadableStream<Uint8Array>({
    start(controller) {
      if (bytes.byteLength > 0) controller.enqueue(bytes);
      controller.close();
    },
  });
}

function fromBase64(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}
