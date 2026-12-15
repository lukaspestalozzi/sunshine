// Reading and validating a case (spec/cases/README.md section 1). Trust-critical (QA-8).
//
// A case that cannot be read as the README defines it is malformed, and a malformed case fails
// (README 2.8). Nothing here guesses: a missing field, a field of the wrong type and a field the
// README does not have are each a reason.

import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { parse } from 'smol-toml';

/** The case cannot be read as spec/cases/README.md defines it. The message says why. */
export class MalformedCase extends Error {
  override name = 'MalformedCase';
}

export const PLATFORMS = ['android', 'ios', 'web'] as const;

/** The fields of case.toml, in the order in which the README lists them. */
const TOP_FIELDS = ['ref', 'description', 'rules', 'kind', 'dem', 'platforms', 'input', 'expected', 'tolerance'];

/** A TOML table as the parser gives it: a plain object. A TOML date is an object too, and no table. */
function isTable(v: unknown): v is Record<string, unknown> {
  if (v === null || typeof v !== 'object' || Array.isArray(v)) return false;
  const proto: unknown = Object.getPrototypeOf(v);
  return proto === null || proto === Object.prototype;
}

const show = (v: unknown): string => {
  if (typeof v === 'bigint') return `${v}n`;
  const s = JSON.stringify(v);
  return s === undefined ? String(v) : s.length > 60 ? `${s.slice(0, 57)}...` : s;
};

/**
 * A table of a case, read field by field. It remembers which fields were taken, so that the
 * runner can fail a case whose input holds a field that its kind does not know (README 2.8).
 * A field of another type than the one asked for makes the case malformed.
 */
export class Fields {
  readonly #table: Readonly<Record<string, unknown>>;
  readonly #where: string;
  readonly #taken = new Set<string>();
  readonly #children: Fields[] = [];

  constructor(table: Readonly<Record<string, unknown>>, where: string) {
    this.#table = table;
    this.#where = where;
  }

  /** The names of the table's fields, as written. Taking a name here takes no field. */
  names(): string[] {
    return Object.keys(this.#table);
  }

  /** Whether the table holds the field. Asking takes no field. */
  has(name: string): boolean {
    return Object.hasOwn(this.#table, name);
  }

  #take(name: string): unknown {
    if (!this.has(name)) throw new MalformedCase(`${this.#where}.${name} is missing`);
    this.#taken.add(name);
    return this.#table[name];
  }

  #wrong(name: string, what: string, v: unknown): MalformedCase {
    return new MalformedCase(`${this.#where}.${name} must be ${what}, found ${show(v)}`);
  }

  /** The field as it is in the file: for a kind that reads a form of its own. */
  value(name: string): unknown {
    return this.#take(name);
  }

  number(name: string): number {
    const v = this.#take(name);
    if (typeof v !== 'number' || !Number.isFinite(v)) throw this.#wrong(name, 'a number', v);
    return v;
  }

  integer(name: string): number {
    const v = this.#take(name);
    if (typeof v !== 'number' || !Number.isSafeInteger(v)) throw this.#wrong(name, 'an integer', v);
    return v;
  }

  string(name: string): string {
    const v = this.#take(name);
    if (typeof v !== 'string') throw this.#wrong(name, 'a string', v);
    return v;
  }

  boolean(name: string): boolean {
    const v = this.#take(name);
    if (typeof v !== 'boolean') throw this.#wrong(name, 'true or false', v);
    return v;
  }

  numbers(name: string): number[] {
    const v = this.#take(name);
    if (!Array.isArray(v) || !v.every((x) => typeof x === 'number' && Number.isFinite(x)))
      throw this.#wrong(name, 'an array of numbers', v);
    return [...v] as number[];
  }

  integers(name: string): number[] {
    const v = this.#take(name);
    if (!Array.isArray(v) || !v.every((x) => typeof x === 'number' && Number.isSafeInteger(x)))
      throw this.#wrong(name, 'an array of integers', v);
    return [...v] as number[];
  }

  strings(name: string): string[] {
    const v = this.#take(name);
    if (!Array.isArray(v) || !v.every((x) => typeof x === 'string')) throw this.#wrong(name, 'an array of strings', v);
    return [...v] as string[];
  }

  /** A number, or an array of numbers: `azimuth_deg`, `upper_edge_deg` (README 2.6, 3.7). */
  numberOrNumbers(name: string): number | number[] {
    const v = this.#take(name);
    if (typeof v === 'number' && Number.isFinite(v)) return v;
    if (Array.isArray(v) && v.every((x) => typeof x === 'number' && Number.isFinite(x))) return [...v] as number[];
    throw this.#wrong(name, 'a number or an array of numbers', v);
  }

  /** `[lat, lon]` (README 3.16) or `[degrees, minutes, seconds]` (2.1): an array of exactly `length` numbers. */
  tuple(name: string, length: number): number[] {
    const v = this.numbers(name);
    if (v.length !== length) throw this.#wrong(name, `an array of ${length} numbers`, v);
    return v;
  }

  /** `points = [[lat, lon], ...]` (README 2.2) and the like: an array of arrays of exactly `length` numbers. */
  tuples(name: string, length: number): number[][] {
    const v = this.#take(name);
    const ok =
      Array.isArray(v) &&
      v.every(
        (p) => Array.isArray(p) && p.length === length && p.every((x) => typeof x === 'number' && Number.isFinite(x)),
      );
    if (!ok) throw this.#wrong(name, `an array of arrays of ${length} numbers`, v);
    return (v as number[][]).map((p) => [...p]);
  }

  /** A table of the table, such as `[input.terrain]`; its own fields are taken from it. */
  table(name: string): Fields {
    const v = this.#take(name);
    if (!isTable(v)) throw this.#wrong(name, 'a table', v);
    const child = new Fields(v, `${this.#where}.${name}`);
    this.#children.push(child);
    return child;
  }

  /** An array of inline tables, such as `sectors` or `samples`. */
  tables(name: string): Fields[] {
    const v = this.#take(name);
    if (!Array.isArray(v) || !v.every(isTable)) throw this.#wrong(name, 'an array of inline tables', v);
    const children = v.map((t, i) => new Fields(t, `${this.#where}.${name}[${i}]`));
    this.#children.push(...children);
    return children;
  }

  /** The fields that nothing took, with their place: `input.height_pt`, `input.terrain.sectors[0].colour`. */
  unused(): string[] {
    const own = this.names()
      .filter((n) => !this.#taken.has(n))
      .map((n) => `${this.#where}.${n}`);
    return [...own, ...this.#children.flatMap((c) => c.unused())];
  }
}

export interface CaseFile {
  /** The case's folder name: its name in the report. */
  readonly name: string;
  /** The case's folder, absolute. */
  readonly dir: string;
  readonly ref: string;
  readonly description: string;
  readonly rules: readonly string[];
  readonly kind: string;
  readonly dem: readonly string[];
  readonly platforms: readonly string[];
  /** `[input]`. A kind takes every field that its kind defines and the case holds; a field that is left fails the case. */
  readonly input: Fields;
  /** `[expected]`, as written. Only the fields present are checked; `compare.ts` reads them. */
  readonly expected: Readonly<Record<string, unknown>>;
  /** `[tolerance]`, as written; `compare.ts` reads it. */
  readonly tolerance: Readonly<Record<string, unknown>>;
}

function stringArray(v: unknown, field: string, each: RegExp, what: string): string[] {
  if (!Array.isArray(v) || !v.every((x) => typeof x === 'string'))
    throw new MalformedCase(`${field} must be an array of strings, found ${show(v)}`);
  for (const x of v as string[]) if (!each.test(x)) throw new MalformedCase(`${field}: ${show(x)} is no ${what}`);
  if (new Set(v).size !== v.length) throw new MalformedCase(`${field} names an entry twice: ${show(v)}`);
  return [...v] as string[];
}

/** Reads a case from the text of its case.toml. Throws MalformedCase. */
export function parseCase(text: string, name: string, dir: string): CaseFile {
  let doc: Record<string, unknown>;
  try {
    doc = parse(text) as Record<string, unknown>;
  } catch (error) {
    const reason = error instanceof Error ? error.message.split('\n')[0] : String(error);
    throw new MalformedCase(`case.toml is no TOML: ${reason}`);
  }
  const keys = Object.keys(doc);
  for (const k of keys) {
    if (!TOP_FIELDS.includes(k)) throw new MalformedCase(`case.toml holds the unknown field ${show(k)}`);
  }
  for (const k of TOP_FIELDS) {
    if (k !== 'platforms' && !Object.hasOwn(doc, k)) throw new MalformedCase(`case.toml has no ${k}`);
  }
  const order = TOP_FIELDS.filter((k) => keys.includes(k));
  if (keys.join(' ') !== order.join(' '))
    throw new MalformedCase(`case.toml holds its fields in the order ${keys.join(', ')}; it is ${order.join(', ')}`);

  const { ref, description, kind } = doc;
  if (typeof ref !== 'string' || !/^(?:REF-[1-9][0-9]*)?$/.test(ref))
    throw new MalformedCase(`ref must be "REF-<n>", or "" for a case added by a generation, found ${show(ref)}`);
  if (typeof description !== 'string' || description.trim() === '' || /[\r\n]/.test(description))
    throw new MalformedCase(`description must be one line of text, found ${show(description)}`);
  if (typeof kind !== 'string' || kind === '') throw new MalformedCase(`kind must be a string, found ${show(kind)}`);
  const rules = stringArray(doc.rules, 'rules', /^[A-Z]+-[0-9]+$/, 'rule id');
  const dem = stringArray(doc.dem, 'dem', /^\S+$/, 'tile set');
  const platforms =
    doc.platforms === undefined
      ? [...PLATFORMS]
      : stringArray(doc.platforms, 'platforms', /^(?:android|ios|web)$/, 'platform');
  for (const k of ['input', 'expected', 'tolerance']) {
    if (!isTable(doc[k])) throw new MalformedCase(`[${k}] must be a table, found ${show(doc[k])}`);
  }
  return {
    name,
    dir,
    ref,
    description,
    rules,
    kind,
    dem,
    platforms,
    input: new Fields(doc.input as Record<string, unknown>, 'input'),
    expected: doc.expected as Record<string, unknown>,
    tolerance: doc.tolerance as Record<string, unknown>,
  };
}

/** Reads the case of a folder. Throws MalformedCase, also for a folder without a case.toml. */
export function readCase(dir: string): CaseFile {
  const file = path.join(dir, 'case.toml');
  if (!existsSync(file)) throw new MalformedCase('the folder has no case.toml');
  return parseCase(readFileSync(file, 'utf8'), path.basename(dir), dir);
}

/** `#RRGGBB` as [R, G, B] (README 3.5, 3.6). Throws MalformedCase. */
export function parseColour(text: string): [number, number, number] {
  const m = /^#([0-9A-Fa-f]{2})([0-9A-Fa-f]{2})([0-9A-Fa-f]{2})$/.exec(text);
  if (!m) throw new MalformedCase(`${show(text)} is no colour #RRGGBB`);
  return [Number.parseInt(m[1]!, 16), Number.parseInt(m[2]!, 16), Number.parseInt(m[3]!, 16)];
}

/** `"z/x/y"` as a tile key (README 2.4). Throws MalformedCase. */
export function parseTileKey(text: string): { z: number; x: number; y: number } {
  const m = /^(0|[1-9][0-9]?)\/(0|[1-9][0-9]*)\/(0|[1-9][0-9]*)$/.exec(text);
  if (!m) throw new MalformedCase(`${show(text)} is no tile key z/x/y`);
  const [z, x, y] = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (z > 30 || x >= 2 ** z || y >= 2 ** z) throw new MalformedCase(`${show(text)} is no tile of zoom ${z}`);
  return { z, x, y };
}
