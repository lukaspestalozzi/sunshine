// The types of load.mjs.

/** A case's kind is none of the README's, or has no file: "a case of a kind the runner does not know fails" (QA-4). */
export class UnknownKind extends Error {}

/** What a kind's file exports. `check` has the type `Check` of context.ts. */
export interface KindModule {
  check(c: never, ctx: never): Promise<unknown>;
}

/** The kinds of spec/cases/README.md section 3. */
export const KINDS: readonly string[];

/** The kinds that have their file, in the README's order. */
export function knownKinds(): string[];

/** The module of a kind: what `kinds/<kind>.ts` exports. Throws UnknownKind. */
export function loadKind(kind: string): Promise<KindModule>;

/** The app's calculations: every export of every module `web/src/core/*.ts`, by its name. */
export function loadCalc(): Promise<Readonly<Record<string, unknown>>>;
