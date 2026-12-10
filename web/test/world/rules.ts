/**
 * The answer rules of STEPS.md 6.2 (steps 8–18) and what they decide for one request: for each
 * aspect of an answer (its outcome, delay, each added header, file size), the latest rule that
 * applies to the request decides. A rule applies to a request it matches unless a later `reset` rule
 * (step 14) matches it too; a `next` rule applies to the next `count` requests to its server sent
 * from the rule on, and lapses once used.
 */
import type { AnswerRule, Defect, Host, PlaceRow, RequestMatch, TileKey } from '../../src/e2e/test-api';

/** What a request asks for, read from its address. */
export type Target =
  | { readonly kind: 'map' | 'dem'; readonly key: TileKey; readonly z: number }
  | { readonly kind: 'search'; readonly q: string }
  | { readonly kind: 'unknown' };

export interface SimRequest {
  readonly url: string;
  readonly host: Host;
  readonly target: Target;
  /** The `next` rules (by order) that this request used when it was sent. */
  readonly claimed: ReadonlySet<number>;
}

export type Outcome =
  | { readonly kind: 'status'; readonly status: number; readonly header: string | null }
  | { readonly kind: 'hold' }
  | { readonly kind: 'network-error' }
  | { readonly kind: 'defect'; readonly defect: Defect }
  | { readonly kind: 'places'; readonly places: readonly PlaceRow[] };

export interface Aspects {
  /** null: the default answer of STEPS.md 4.1. */
  readonly outcome: Outcome | null;
  readonly delayMs: number;
  /** Added to the 200 and 304 answers, by lower-case name: [name as written, value]. */
  readonly headers: ReadonlyMap<string, readonly [string, string]>;
  readonly fileKiB: number | null;
}

interface Entry {
  readonly order: number;
  readonly rule: AnswerRule;
  /** What is left of a `next` rule. */
  remaining: number;
}

const TILE_PATH = /^\/(\d+)\/(\d+)\/(\d+)\.(png|webp)$/;

export function targetOf(url: string, host: Host): Target {
  const parsed = new URL(url);
  if (host === 'photon.komoot.io') {
    return parsed.pathname === '/api/'
      ? { kind: 'search', q: parsed.searchParams.get('q') ?? '' }
      : { kind: 'unknown' };
  }
  const m = TILE_PATH.exec(parsed.pathname);
  if (m === null || parsed.search !== '') return { kind: 'unknown' };
  const ext = m[4];
  const kind = host === 'tile.opentopomap.org' ? 'map' : 'dem';
  if ((kind === 'map') !== (ext === 'png')) return { kind: 'unknown' };
  return { kind, key: `${m[1]}/${m[2]}/${m[3]}`, z: Number(m[1]) };
}

/** Whether a match selects a request, `next` rules aside (their claims decide). */
export function matches(match: RequestMatch, request: Pick<SimRequest, 'host' | 'target'>): boolean {
  const t = request.target;
  if ('every' in match) return request.host === match.every;
  if ('next' in match) return request.host === match.next;
  if ('mapTiles' in match || 'demTiles' in match) {
    const kind = 'mapTiles' in match ? 'map' : 'dem';
    if (t.kind !== kind) return false;
    // The zooms named, as a list (contract: `13 and 14` is those two, `10 to 14` each between).
    if (match.zooms !== undefined && !match.zooms.includes(t.z)) return false;
    return match.key === undefined || match.key === t.key;
  }
  if (t.kind !== 'search') return false;
  return match.q === undefined || match.q === t.q;
}

function parseHeader(line: string): readonly [string, string] {
  const colon = line.indexOf(':');
  if (colon < 0) throw new Error(`a header is written "Name: value": ${line}`);
  return [line.slice(0, colon).trim(), line.slice(colon + 1).trim()];
}

export class RuleBook {
  private readonly entries: Entry[] = [];
  private nextOrder = 1;

  constructor(rules: readonly AnswerRule[] = []) {
    for (const rule of rules) this.add(rule);
  }

  add(rule: AnswerRule): void {
    const remaining = 'next' in rule.match ? rule.match.count : Number.POSITIVE_INFINITY;
    this.entries.push({ order: this.nextOrder++, rule, remaining });
  }

  /** At sending: the `next` rules this request uses (each lapses once its count is used). */
  claim(request: Pick<SimRequest, 'host' | 'target'>): Set<number> {
    const claimed = new Set<number>();
    for (const e of this.entries) {
      if ('next' in e.rule.match && !('reset' in e.rule) && e.remaining > 0 && matches(e.rule.match, request)) {
        e.remaining--;
        claimed.add(e.order);
      }
    }
    return claimed;
  }

  /** The aspects of the answer to `request` by the rules now; `withoutHold` for step 13. */
  aspects(request: SimRequest, withoutHold = false): Aspects {
    const applying = this.entries.filter((e) => this.applies(e, request));
    let outcome: Outcome | null = null;
    let delayMs = 0;
    let fileKiB: number | null = null;
    const headers = new Map<string, readonly [string, string]>();
    for (const { rule } of applying) {
      if ('status' in rule) outcome = { kind: 'status', status: rule.status, header: rule.header ?? null };
      else if ('hold' in rule || 'refuse' in rule) {
        if (!withoutHold) outcome = { kind: 'hold' };
      } else if ('networkError' in rule) outcome = { kind: 'network-error' };
      else if ('defect' in rule) outcome = { kind: 'defect', defect: rule.defect };
      else if ('places' in rule) outcome = { kind: 'places', places: rule.places };
      else if ('delayMs' in rule) delayMs = rule.delayMs;
      else if ('fileKiB' in rule) fileKiB = rule.fileKiB;
      else if ('addHeader' in rule) {
        const header = parseHeader(rule.addHeader);
        headers.set(header[0].toLowerCase(), header);
      }
    }
    return { outcome, delayMs, headers, fileKiB };
  }

  /** The rules for the next launch: in order, `next` rules with what is left, lapsed ones left out. */
  snapshot(): AnswerRule[] {
    return this.entries
      .filter((e) => e.remaining > 0)
      .map((e) =>
        'next' in e.rule.match && !('reset' in e.rule)
          ? { ...e.rule, match: { next: e.rule.match.next, count: e.remaining } }
          : e.rule,
      );
  }

  private applies(entry: Entry, request: SimRequest): boolean {
    if ('reset' in entry.rule) return false;
    const { match } = entry.rule;
    if ('next' in match ? !request.claimed.has(entry.order) : !matches(match, request)) return false;
    // A later reset that matches the request ends this rule for it.
    return !this.entries.some((e) => e.order > entry.order && 'reset' in e.rule && matches(e.rule.match, request));
  }
}
