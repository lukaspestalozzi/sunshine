/**
 * Step 49: a language as English names it, `German (Switzerland)`, to its BCP 47 tag `de-CH`, by
 * the names that `Intl.DisplayNames` gives in English for the two-letter language and region codes.
 */
const LETTERS = 'abcdefghijklmnopqrstuvwxyz';

/** English names of regions that CLDR has since renamed, as people still write them. */
const FORMER_REGION_NAMES: Record<string, string> = {
  Turkey: 'TR',
  'Czech Republic': 'CZ',
  Swaziland: 'SZ',
  Macedonia: 'MK',
};

function codeOf(name: string, type: 'language' | 'region'): string | undefined {
  const names = new Intl.DisplayNames(['en'], { type, fallback: 'none' });
  for (const a of LETTERS) {
    for (const b of LETTERS) {
      const code = type === 'language' ? `${a}${b}` : `${a}${b}`.toUpperCase();
      try {
        if (names.of(code) === name) return code;
      } catch {
        // not a code
      }
    }
  }
  return undefined;
}

export function languageTag(written: string): string {
  const m = /^(.+?)(?: \((.+)\))?$/.exec(written);
  if (!m) throw new Error(`not a language: ${written}`);
  const lang = codeOf(m[1]!, 'language');
  if (!lang) throw new Error(`no language is named ${m[1]} in English`);
  if (m[2] === undefined) return lang;
  const region = FORMER_REGION_NAMES[m[2]] ?? codeOf(m[2], 'region');
  if (!region) throw new Error(`no region is named ${m[2]} in English`);
  // Canonical form: a deprecated code that shares the name (e.g. DD for Germany) becomes the current one.
  return Intl.getCanonicalLocales(`${lang}-${region}`)[0]!;
}
