// Types of the modules that the harness imports from outside `web/tests/` and that carry none of
// their own. A pattern here applies only where the file itself gives no types.

/** `tools/spec/lib/steps-doc.mjs`: the vocabulary of openspec/STEPS.md and its matcher (D6.2). */
declare module '*/tools/spec/lib/steps-doc.mjs' {
  export type Capture =
    { readonly type: string; readonly text: string } | { readonly alt: string } | { readonly opt: boolean };
  export interface VocabularyStep {
    readonly number: number;
    readonly pattern: string;
    readonly section: string;
    readonly description: string;
    /** The S column: whether the step settles (5.3) and whether it moves S. */
    readonly s: {
      readonly raw: string;
      readonly settle: 'always' | 'never' | 'conditional';
      readonly advances: boolean;
    };
    readonly on: readonly ('android' | 'ios' | 'web')[];
    readonly parameters: readonly string[];
    readonly timing: boolean;
  }
  export interface Vocabulary {
    readonly version: string;
    readonly steps: readonly VocabularyStep[];
    readonly byNumber: ReadonlyMap<number, VocabularyStep>;
    readonly namedPositions: readonly {
      readonly name: string;
      readonly latitude: string;
      readonly longitude: string;
    }[];
    readonly testIds: readonly { readonly id: string; readonly on: readonly string[]; readonly regex: RegExp }[];
  }
  export class VocabularyError extends Error {
    readonly problems: readonly string[];
  }
  export function loadVocabulary(root: string): Vocabulary;
  export function matchStep(
    vocabulary: Vocabulary,
    text: string,
  ): { readonly step: VocabularyStep; readonly readings: readonly (readonly Capture[])[] }[];
}

/** `tools/spec/lib/markdown.mjs`: a table line as the spec tooling reads it. */
declare module '*/tools/spec/lib/markdown.mjs' {
  export function splitTableRow(line: string): string[] | null;
}

/** The list of the step files, written by `web/scripts/scenarios.mjs` before a run (D6.2): one import per
 *  file of `web/tests/steps/`. */
declare module '*/.cache/steps.ts' {}

/** `web/src/data/settings-format.ts` (D4.6), as far as the harness uses it. Package 04 writes the file; this
 *  holds its signature for a tree that does not have it yet. */
declare module '*/src/data/settings-format.ts' {
  export function toEntries(
    settings: Readonly<Record<string, never>>,
    kept: { readonly lastView?: { readonly lat: number; readonly lon: number; readonly zoom: number } | null },
  ): Record<string, string>;
}
