/**
 * From a pattern of STEPS.md section 6, written as STEPS.md writes it, to the Cucumber
 * expressions that playwright-bdd matches (STEPS.md 3.1).
 *
 * STEPS.md patterns have optional parts that hold parameters, such as `( {tolerance})`, which
 * Cucumber expressions do not allow, and alternative words whose choice matters, such as
 * `online/offline`, which Cucumber expressions match without saying which one matched. So each
 * pattern is expanded into one Cucumber expression per combination of its optional parts (present
 * or absent) and its alternative words, each `{type}` kept as a parameter. A definition then gets,
 * in the order of the pattern: every parameter (undefined where its optional part is absent),
 * every alternative word chosen, and for every optional part whether it is present.
 */

export type Token =
  | { t: 'lit'; s: string }
  | { t: 'param'; name: string }
  | { t: 'alt'; words: string[] }
  | { t: 'opt'; body: Token[] };

const isWordChar = (c: string | undefined): boolean => c !== undefined && /[\p{L}\p{N}]/u.test(c);

/** Splits a pattern into tokens, as tools/lib/steps.mjs reads it (STEPS.md 3.1). */
export function tokenize(pattern: string): Token[] {
  const top: Token[] = [];
  let into = top;
  let opt: Token[] | undefined;
  let lit = '';
  const flush = (): void => {
    if (lit !== '') into.push({ t: 'lit', s: lit });
    lit = '';
  };
  let i = 0;
  while (i < pattern.length) {
    const c = pattern[i]!;
    if (c === '{') {
      const j = pattern.indexOf('}', i);
      if (j < 0) throw new Error(`unclosed {: ${pattern}`);
      flush();
      into.push({ t: 'param', name: pattern.slice(i + 1, j) });
      i = j + 1;
    } else if (c === '(') {
      if (opt) throw new Error(`nested optional part: ${pattern}`);
      flush();
      opt = [];
      into = opt;
      i += 1;
    } else if (c === ')') {
      if (!opt) throw new Error(`unopened ): ${pattern}`);
      flush();
      top.push({ t: 'opt', body: opt });
      opt = undefined;
      into = top;
      i += 1;
    } else {
      const alt = /^[^\s{}()/]+(?:\/[^\s{}()/]+)+/.exec(pattern.slice(i));
      if (alt && !isWordChar(pattern[i - 1])) {
        flush();
        into.push({ t: 'alt', words: alt[0].split('/') });
        i += alt[0].length;
      } else {
        lit += c;
        i += 1;
      }
    }
  }
  if (opt) throw new Error(`unclosed (: ${pattern}`);
  flush();
  return top;
}

/** One expansion: a Cucumber expression and how its arguments map back to the pattern. */
export interface Expansion {
  expression: string;
  /** For each parameter of the pattern, in order: whether this expansion holds it. */
  paramsPresent: boolean[];
  /** For each alternative of the pattern, in order: the word this expansion holds. */
  alternatives: string[];
  /** For each optional part of the pattern, in order: whether this expansion holds it. */
  optionals: boolean[];
  /** The parameter types of the parameters this expansion holds, in order. */
  paramNames: string[];
}

/** Escapes what Cucumber expressions treat specially in literal text. */
export function escapeLiteral(s: string): string {
  return s.replace(/[\\(){}/]/g, (c) => `\\${c}`);
}

export function expand(pattern: string): Expansion[] {
  const tokens = tokenize(pattern);
  // Every choice point in order of appearance: optional parts and alternatives (also inside an
  // optional part); the expansions are their cartesian product.
  type Choice = { kind: 'opt' } | { kind: 'alt'; words: string[] };
  const choices: Choice[] = [];
  const collect = (ts: Token[]): void => {
    for (const tok of ts) {
      if (tok.t === 'opt') {
        choices.push({ kind: 'opt' });
        collect(tok.body);
      } else if (tok.t === 'alt') choices.push({ kind: 'alt', words: tok.words });
    }
  };
  collect(tokens);

  const combos: number[][] = [[]];
  for (const ch of choices) {
    const n = ch.kind === 'opt' ? 2 : ch.words.length;
    const next: number[][] = [];
    for (const c of combos) for (let k = 0; k < n; k += 1) next.push([...c, k]);
    combos.splice(0, combos.length, ...next);
  }

  const seen = new Set<string>();
  return combos.flatMap((combo) => {
    let ci = 0;
    let expression = '';
    const paramsPresent: boolean[] = [];
    const alternatives: string[] = [];
    const optionals: boolean[] = [];
    const paramNames: string[] = [];
    const emit = (ts: Token[], present: boolean): void => {
      for (const tok of ts) {
        if (tok.t === 'lit') {
          if (present) expression += escapeLiteral(tok.s);
        } else if (tok.t === 'param') {
          paramsPresent.push(present);
          if (present) {
            expression += `{${tok.name}}`;
            paramNames.push(tok.name);
          }
        } else if (tok.t === 'alt') {
          const k = combo[ci++]!;
          // A word of an absent optional part is not in the text; the definition gets undefined.
          alternatives.push(present ? tok.words[k]! : '');
          if (present) expression += escapeLiteral(tok.words[k]!);
        } else {
          const k = combo[ci++]!;
          optionals.push(present && k === 1);
          emit(tok.body, present && k === 1);
        }
      }
    };
    emit(tokens, true);
    // The words of an alternative inside an absent optional part give the same expression twice.
    if (seen.has(expression)) return [];
    seen.add(expression);
    return [{ expression, paramsPresent, alternatives, optionals, paramNames }];
  });
}

/** The parameter types a pattern uses, in order. */
export function paramNamesOf(pattern: string): string[] {
  const out: string[] = [];
  const walk = (ts: Token[]): void => {
    for (const tok of ts) {
      if (tok.t === 'param') out.push(tok.name);
      else if (tok.t === 'opt') walk(tok.body);
    }
  };
  walk(tokenize(pattern));
  return out;
}
