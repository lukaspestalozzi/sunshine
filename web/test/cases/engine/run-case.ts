/**
 * Runs one case (TEST-4, README 2.8): load and validate it, give its input to the kind's
 * adapter with a fresh tile source, guard the network, and compare every expected field.
 * Every error becomes a failed result; nothing is skipped.
 */
import type { AdapterRegistry, CaseContext, KindAdapter } from './adapter';
import { loadCase, type CaseFolder, type LoadedCase } from './case-file';
import { compareField, type FieldResult } from './compare';
import { KINDS, type KindName } from './kinds';
import { createCaseTiles, type Manifest } from './tiles';
import { parseCaseTime } from './times';

export interface CaseResult {
  /** The case folder's name: the test's name and the report's id. */
  readonly id: string;
  /** e.g. `spec/cases/ref-1`. */
  readonly source: string;
  readonly status: 'passed' | 'failed';
  /** What failed the case apart from its fields: format, computation, tiles, network. */
  readonly errors: readonly string[];
  /** Every field of [expected], compared. */
  readonly fields: readonly FieldResult[];
}

export interface RunOptions {
  readonly adapters: AdapterRegistry;
  readonly manifest: Manifest;
  /** The longest a case may compute. */
  readonly timeoutMs: number;
}

// --- network attempts ----------------------------------------------------------------------------

let running: { readonly violations: string[] } | undefined;
/** Attempts made while no case ran; the case run fails on them. */
export const strayNetworkAttempts: string[] = [];

/** The network guard's listener: the attempt fails the running case. */
export function noteNetworkAttempt(what: string): void {
  (running?.violations ?? strayNetworkAttempts).push(`reached for the network: ${what}`);
}

// --- one case ----------------------------------------------------------------------------------------

export async function runCase(folder: CaseFolder, options: RunOptions): Promise<CaseResult> {
  const failed = (errors: string[], fields: FieldResult[] = []): CaseResult => ({
    id: folder.name,
    source: folder.source,
    status: 'failed',
    errors,
    fields,
  });

  let c: LoadedCase;
  try {
    c = loadCase(folder, options.manifest.sets);
  } catch (e) {
    return failed([`malformed: ${(e as Error).message}`]);
  }

  const violations: string[] = [];
  const errors: string[] = [];
  const zone = typeof c.input['zone'] === 'string' ? c.input['zone'] : undefined;
  const date = typeof c.input['date'] === 'string' ? c.input['date'] : undefined;
  const abort = new AbortController();
  const ctx: CaseContext = {
    name: c.name,
    kind: c.kind,
    dem: c.dem,
    zone,
    instant: (text) => {
      if (date === undefined || zone === undefined) throw new Error('the case has no date and zone');
      return parseCaseTime(text, date, zone);
    },
    tiles: createCaseTiles({
      manifest: options.manifest,
      dem: c.dem,
      allowSynthetic: c.kind === 'elevation' && c.dem.length === 0,
      onViolation: (m) => violations.push(m),
    }),
    signal: abort.signal,
  };

  let computed: Readonly<Record<string, unknown>> = {};
  const savedTz = process.env['TZ'];
  running = { violations };
  if (zone !== undefined) process.env['TZ'] = zone; // the device's zone (TEST-4)
  let timer: NodeJS.Timeout | undefined;
  try {
    const adapter = options.adapters[c.kind] as KindAdapter<KindName>;
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        abort.abort(new Error('timed out'));
        reject(new Error(`the computation took longer than ${options.timeoutMs} ms`));
      }, options.timeoutMs);
    });
    const answer: unknown = await Promise.race([adapter(deepFreeze(structuredClone(c.input)) as never, ctx), timeout]);
    if (answer === null || typeof answer !== 'object' || Array.isArray(answer))
      throw new Error('the adapter returned no fields');
    computed = answer as Record<string, unknown>;
  } catch (e) {
    errors.push(`the computation failed: ${(e as Error).message}`);
  } finally {
    clearTimeout(timer);
    running = undefined;
    if (savedTz === undefined) delete process.env['TZ'];
    else process.env['TZ'] = savedTz;
  }

  errors.push(...violations);
  // An adapter returns only fields of its kind (kinds.ts), never a derived one.
  const spec = KINDS[c.kind];
  for (const key of Object.keys(computed)) {
    if (!Object.hasOwn(spec.expected, key) || Object.hasOwn(spec.derived, key))
      errors.push(`the adapter returned "${key}", not a computed field of ${c.kind}`);
  }

  const fields = Object.keys(c.expected).map((field): FieldResult => {
    try {
      return compareField(c, field, computed);
    } catch (e) {
      return {
        field,
        passed: false,
        expected: c.expected[field],
        computed: undefined,
        tolerance: {},
        message: (e as Error).message,
      };
    }
  });
  if (errors.length > 0 || fields.some((f) => !f.passed)) return failed(errors, fields);
  return { id: c.name, source: c.source, status: 'passed', errors: [], fields };
}

function deepFreeze<T>(value: T): T {
  if (value !== null && typeof value === 'object') {
    Object.freeze(value);
    for (const v of Object.values(value)) deepFreeze(v);
  }
  return value;
}

/** A failed result as text, for the test's failure message. */
export function describeFailure(r: CaseResult): string {
  const lines = [`case ${r.id} (${r.source}) failed`, ...r.errors.map((e) => `  ${e}`)];
  for (const f of r.fields.filter((x) => !x.passed)) {
    lines.push(
      `  ${f.field}: expected ${JSON.stringify(f.expected)}, computed ${JSON.stringify(f.computed)}` +
        `${Object.keys(f.tolerance).length > 0 ? `, tolerance ${JSON.stringify(f.tolerance)}` : ''}` +
        `${f.message === undefined ? '' : ` (${f.message})`}`,
    );
  }
  return lines.join('\n');
}
