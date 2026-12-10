/**
 * The search text as Photon gets it (SRCH-8) and as saved titles are matched against it (SRCH-18).
 * Lower-casing is `toLowerCase`, which is the same in every locale (a Turkish device lower-cases
 * `I` to `i`, not to the dotless `ı`).
 */

/** SRCH-8: trimmed, every run of whitespace one space, lower case. */
export function normalizeText(text: string): string {
  return text.trim().replace(/\s+/g, ' ').toLowerCase();
}

/** SRCH-5 step 1: the field is empty or holds only spaces. */
export function isBlank(text: string): boolean {
  return text.trim() === '';
}

/**
 * SRCH-18's comparison form: each letter decomposed and its marks removed, lower case, `ß` → `ss`,
 * `æ` → `ae`, `ø` → `o`. Marks are removed again after lower-casing, as lower-casing can decompose
 * (`İ` lower-cases to `i` and a combining dot).
 */
export function foldText(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{M}+/gu, '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}+/gu, '')
    .replace(/ß/g, 'ss')
    .replace(/æ/g, 'ae')
    .replace(/ø/g, 'o');
}

/** SRCH-18: the words of a text, folded: runs of letters and digits; anything else separates. */
export function foldedWords(text: string): string[] {
  return foldText(text).match(/[\p{L}\p{N}]+/gu) ?? [];
}

/**
 * SRCH-18: every word of the text begins a word of the title, in any order. A text without any
 * word matches nothing.
 */
export function wordsMatch(textWords: readonly string[], titleWords: readonly string[]): boolean {
  if (textWords.length === 0) return false;
  return textWords.every((word) => titleWords.some((titleWord) => titleWord.startsWith(word)));
}

/** SRCH-16: names compared ignoring case and accents as SRCH-18 compares, spaces collapsed. */
export function sameName(a: string, b: string): boolean {
  return nameKey(a) === nameKey(b);
}

export function nameKey(name: string): string {
  return foldText(name).trim().replace(/\s+/g, ' ');
}
