// Typefaces, sizes and the glyphs of the bundled fonts (steps 138 and 232). Package 02 wrote the
// interface; package 12 owns the file.
//
// Step 138 reads, for every text of the element (each element inside it, itself included, that
// holds text of its own), the computed `font-family` list and `font-size`, and the faces that the
// page has loaded (`document.fonts`). The typeface that draws a text is the first family of the list
// that has a loaded face whose `unicode-range` covers every character of the text; a generic
// family (`sans-serif`, ...) where the list reaches one; else the first named family, with a note
// that no face of it is loaded. Before it reads, the step lets the page finish loading the fonts
// it uses (`document.fonts.ready`): drawing has not ended before (5.2).
//
// Step 232 reads the `@font-face` rules of the page's style sheets that name the family (D9 gap 1),
// takes from each the first source that is a font file (`url(...)`; a `local()` font is not
// shipped), and reads the `cmap` table of that file: sfnt (TrueType, OpenType), WOFF, or WOFF2,
// whose tables are decompressed with `node:zlib`'s Brotli. A file of the website's own origin is
// fetched by the blank page of the origin; a `data:` address is read as it is; a file of another
// host is not shipped and is left out. A character has a glyph of its own when a face whose
// `unicode-range` covers it maps it to a glyph other than 0.

import { brotliDecompressSync, inflateSync } from 'node:zlib';
import type { Target } from './params.ts';
import { targetText } from './params.ts';
import type { World, WorldPart } from './world.ts';

export interface Fonts extends WorldPart {
  /** The typeface that the element's text is drawn in, and its size in pt. */
  of(target: Target): Promise<{ readonly family: string; readonly sizePt: number }>;
  /** Package 12: every text of the element with its typeface and size. */
  texts(target: Target): Promise<FontRun[]>;
  /** Package 12: the faces of the family that the page's `@font-face` rules declare, with their code points. */
  faces(family: string): Promise<Face[]>;
}

export interface FontRun {
  /** The element that holds the text: its test id, or its tag. */
  readonly where: string;
  readonly text: string;
  readonly family: string;
  readonly sizePt: number;
}

export interface Face {
  /** The address of the file, as the rule resolves it (shortened for a `data:` address). */
  readonly source: string;
  readonly unicodeRange: string;
  /** The code points that the file's `cmap` maps to a glyph other than 0; null where the file is not shipped
   *  (another host, or no `url()` source). */
  readonly codePoints: ReadonlySet<number> | null;
}

// --- unicode-range ---------------------------------------------------------------------------------

/** A `unicode-range` as ranges of code points; an empty text is every code point (CSS Fonts 4). */
export function parseUnicodeRange(text: string): [number, number][] {
  const trimmed = text.trim();
  if (trimmed === '') return [[0, 0x10ffff]];
  const out: [number, number][] = [];
  for (const raw of trimmed.split(',')) {
    const part = raw.trim().replace(/^u\+/i, '');
    if (part.includes('?')) {
      out.push([Number.parseInt(part.replaceAll('?', '0'), 16), Number.parseInt(part.replaceAll('?', 'F'), 16)]);
    } else if (part.includes('-')) {
      const [a, b] = part.split('-');
      out.push([Number.parseInt(a!, 16), Number.parseInt(b!, 16)]);
    } else {
      const v = Number.parseInt(part, 16);
      out.push([v, v]);
    }
  }
  for (const [a, b] of out) {
    if (!Number.isFinite(a) || !Number.isFinite(b)) throw new Error(`"${text}" is no unicode-range`);
  }
  return out;
}

export function rangeCovers(ranges: readonly (readonly [number, number])[], codePoint: number): boolean {
  return ranges.some(([a, b]) => codePoint >= a && codePoint <= b);
}

// --- font files ------------------------------------------------------------------------------------

/** The 63 known tags of WOFF2, by their index (WOFF2 5.1). */
// biome-ignore format: a table
const WOFF2_TAGS = [
  'cmap', 'head', 'hhea', 'hmtx', 'maxp', 'name', 'OS/2', 'post', 'cvt ', 'fpgm', 'glyf', 'loca', 'prep', 'CFF ',
  'VORG', 'EBDT', 'EBLC', 'gasp', 'hdmx', 'kern', 'LTSH', 'PCLT', 'VDMX', 'vhea', 'vmtx', 'BASE', 'GDEF', 'GPOS',
  'GSUB', 'EBSC', 'JSTF', 'MATH', 'CBDT', 'CBLC', 'COLR', 'CPAL', 'SVG ', 'sbix', 'acnt', 'avar', 'bdat', 'bloc',
  'bsln', 'cvar', 'fdsc', 'feat', 'fmtx', 'fvar', 'gvar', 'hsty', 'just', 'lcar', 'mort', 'morx', 'opbd', 'prop',
  'trak', 'Zapf', 'Silf', 'Glat', 'Gloc', 'Feat', 'Sill',
];

const tagAt = (bytes: Uint8Array, at: number): string => String.fromCharCode(...bytes.subarray(at, at + 4));

/** Reads one table of a font file: sfnt, WOFF or WOFF2. Null when the file has no such table. */
export function fontTable(file: Uint8Array, tag: string): Uint8Array | null {
  const view = new DataView(file.buffer, file.byteOffset, file.byteLength);
  const signature = tagAt(file, 0);
  if (signature === 'wOF2') return woff2Table(file, view, tag);
  if (signature === 'wOFF') {
    const count = view.getUint16(12);
    for (let k = 0; k < count; k++) {
      const at = 44 + k * 20;
      if (tagAt(file, at) !== tag) continue;
      const offset = view.getUint32(at + 4);
      const compressed = view.getUint32(at + 8);
      const length = view.getUint32(at + 12);
      const data = file.subarray(offset, offset + compressed);
      return compressed < length ? new Uint8Array(inflateSync(data)) : data;
    }
    return null;
  }
  if (signature === 'ttcf') throw new Error('a font collection is not read');
  const version = view.getUint32(0);
  if (version !== 0x00010000 && signature !== 'OTTO' && signature !== 'true') {
    throw new Error('the file is no font: neither sfnt, WOFF nor WOFF2');
  }
  const count = view.getUint16(4);
  for (let k = 0; k < count; k++) {
    const at = 12 + k * 16;
    if (tagAt(file, at) !== tag) continue;
    const offset = view.getUint32(at + 8);
    return file.subarray(offset, offset + view.getUint32(at + 12));
  }
  return null;
}

function woff2Table(file: Uint8Array, view: DataView, tag: string): Uint8Array | null {
  if (tagAt(file, 4) === 'ttcf') throw new Error('a font collection is not read');
  const count = view.getUint16(12);
  const compressedLength = view.getUint32(20);
  let at = 48;
  const base128 = (): number => {
    let value = 0;
    for (let k = 0; k < 5; k++) {
      const byte = file[at++]!;
      value = value * 128 + (byte & 0x7f);
      if ((byte & 0x80) === 0) return value;
    }
    throw new Error('a WOFF2 number is longer than 5 bytes');
  };
  const tables: { tag: string; length: number }[] = [];
  for (let k = 0; k < count; k++) {
    const flags = file[at++]!;
    const index = flags & 0x3f;
    let name: string;
    if (index === 63) {
      name = tagAt(file, at);
      at += 4;
    } else {
      name = WOFF2_TAGS[index] ?? '????';
    }
    const version = flags >> 6;
    const original = base128();
    // glyf and loca are transformed under version 0; every other table under a version other than 0.
    const transformed = name === 'glyf' || name === 'loca' ? version === 0 : version !== 0;
    const length = transformed ? base128() : original;
    tables.push({ tag: name, length });
  }
  const data = new Uint8Array(brotliDecompressSync(file.subarray(at, at + compressedLength)));
  let offset = 0;
  for (const table of tables) {
    if (table.tag === tag) return data.subarray(offset, offset + table.length);
    offset += table.length;
  }
  return null;
}

/** The code points that a `cmap` table maps to a glyph other than 0, from its Unicode subtables. */
export function cmapCodePoints(cmap: Uint8Array): Set<number> {
  const view = new DataView(cmap.buffer, cmap.byteOffset, cmap.byteLength);
  const out = new Set<number>();
  const count = view.getUint16(2);
  const seen = new Set<number>();
  for (let k = 0; k < count; k++) {
    const platform = view.getUint16(4 + k * 8);
    const encoding = view.getUint16(6 + k * 8);
    const offset = view.getUint32(8 + k * 8);
    const unicode = platform === 0 || (platform === 3 && (encoding === 1 || encoding === 10));
    if (!unicode || seen.has(offset)) continue;
    seen.add(offset);
    readSubtable(view, offset, out);
  }
  return out;
}

function readSubtable(view: DataView, at: number, out: Set<number>): void {
  const format = view.getUint16(at);
  if (format === 0) {
    for (let c = 0; c < 256; c++) if (view.getUint8(at + 6 + c) !== 0) out.add(c);
  } else if (format === 4) {
    const segments = view.getUint16(at + 6) / 2;
    const ends = at + 14;
    const starts = ends + segments * 2 + 2;
    const deltas = starts + segments * 2;
    const rangeOffsets = deltas + segments * 2;
    for (let s = 0; s < segments; s++) {
      const end = view.getUint16(ends + s * 2);
      const start = view.getUint16(starts + s * 2);
      const delta = view.getUint16(deltas + s * 2);
      const rangeAt = rangeOffsets + s * 2;
      const rangeOffset = view.getUint16(rangeAt);
      for (let c = start; c <= end && c !== 0xffff; c++) {
        let glyph: number;
        if (rangeOffset === 0) glyph = (c + delta) & 0xffff;
        else {
          glyph = view.getUint16(rangeAt + rangeOffset + (c - start) * 2);
          if (glyph !== 0) glyph = (glyph + delta) & 0xffff;
        }
        if (glyph !== 0) out.add(c);
      }
    }
  } else if (format === 6) {
    const first = view.getUint16(at + 6);
    const entries = view.getUint16(at + 8);
    for (let e = 0; e < entries; e++) if (view.getUint16(at + 10 + e * 2) !== 0) out.add(first + e);
  } else if (format === 12 || format === 13) {
    const groups = view.getUint32(at + 12);
    for (let g = 0; g < groups; g++) {
      const start = view.getUint32(at + 16 + g * 12);
      const end = view.getUint32(at + 20 + g * 12);
      const glyph = view.getUint32(at + 24 + g * 12);
      for (let c = start; c <= end; c++) {
        const id = format === 12 ? glyph + (c - start) : glyph;
        if (id !== 0) out.add(c);
      }
    }
  }
}

/** The code points that a font file maps to a glyph of its own. */
export function fontCodePoints(file: Uint8Array): Set<number> {
  const cmap = fontTable(file, 'cmap');
  if (cmap === null) throw new Error('the font file has no cmap table');
  return cmapCodePoints(cmap);
}

/** Step 232: the characters of a text that no face maps to a glyph of its own, in order, each once. */
export function missingCharacters(faces: readonly Face[], text: string): string[] {
  const missing: string[] = [];
  for (const ch of text) {
    const cp = ch.codePointAt(0)!;
    const has = faces.some((f) => f.codePoints?.has(cp) === true && rangeCovers(parseUnicodeRange(f.unicodeRange), cp));
    if (!has && !missing.includes(ch)) missing.push(ch);
  }
  return missing;
}

/** A character as a message writes it: itself and its code point. */
export function charText(ch: string): string {
  return `${ch} (U+${ch.codePointAt(0)!.toString(16).toUpperCase().padStart(4, '0')})`;
}

// --- the page's side -------------------------------------------------------------------------------

/** Runs in the page: the `@font-face` rules of a family, with their sources resolved. */
function rulesInPage(family: string): { sources: string[]; unicodeRange: string }[] {
  const unquote = (name: string): string => name.trim().replace(/^["']|["']$/g, '');
  const out: { sources: string[]; unicodeRange: string }[] = [];
  const walk = (rules: CSSRuleList, base: string): void => {
    for (const rule of rules) {
      if (rule instanceof CSSFontFaceRule) {
        if (unquote(rule.style.getPropertyValue('font-family')).toLowerCase() !== family.toLowerCase()) continue;
        const src = rule.style.getPropertyValue('src');
        const sources: string[] = [];
        for (const part of src.matchAll(/url\(\s*(?:"([^"]*)"|'([^']*)'|([^)]*?))\s*\)/g)) {
          const written = part[1] ?? part[2] ?? part[3] ?? '';
          try {
            sources.push(new URL(written, base).href);
          } catch {
            sources.push(written);
          }
        }
        out.push({ sources, unicodeRange: rule.style.getPropertyValue('unicode-range') });
      } else if ('cssRules' in rule) {
        try {
          walk((rule as CSSGroupingRule).cssRules, base);
        } catch {
          // A rule whose content the page may not read.
        }
      }
    }
  };
  for (const sheet of document.styleSheets) {
    try {
      walk(sheet.cssRules, sheet.href ?? document.baseURI);
    } catch {
      // A style sheet of another origin: its rules cannot be read, and its fonts are not shipped.
    }
  }
  return out;
}

/** Runs in the page: the texts of an element with their typeface and size. */
async function runsInPage(
  element: Element,
): Promise<{ where: string; text: string; family: string; sizePt: number }[]> {
  await document.fonts.ready;
  const GENERIC = new Set([
    'serif',
    'sans-serif',
    'monospace',
    'cursive',
    'fantasy',
    'system-ui',
    'ui-serif',
    'ui-sans-serif',
    'ui-monospace',
    'ui-rounded',
    'math',
    'emoji',
    'fangsong',
  ]);
  const unquote = (name: string): string => name.trim().replace(/^["']|["']$/g, '');
  const ranges = (text: string): [number, number][] => {
    if (text.trim() === '') return [[0, 0x10ffff]];
    return text.split(',').map((raw) => {
      const part = raw.trim().replace(/^u\+/i, '');
      if (part.includes('?')) {
        return [Number.parseInt(part.replaceAll('?', '0'), 16), Number.parseInt(part.replaceAll('?', 'F'), 16)];
      }
      const [a, b] = part.split('-');
      return [Number.parseInt(a ?? '', 16), Number.parseInt(b ?? a ?? '', 16)];
    });
  };
  const loaded = [...document.fonts].filter((face) => face.status === 'loaded');
  const covers = (family: string, text: string): boolean => {
    const faces = loaded.filter((face) => unquote(face.family).toLowerCase() === family.toLowerCase());
    if (faces.length === 0) return false;
    for (const ch of text) {
      if (/\s/.test(ch)) continue;
      const cp = ch.codePointAt(0) ?? 0;
      if (!faces.some((face) => ranges(face.unicodeRange).some(([a, b]) => cp >= a && cp <= b))) return false;
    }
    return true;
  };
  const shown = (at: Element): boolean => {
    const check = (at as Element & { checkVisibility?: (options: object) => boolean }).checkVisibility;
    return typeof check === 'function' ? check.call(at, { checkOpacity: true, checkVisibilityCSS: true }) : true;
  };
  const out: { where: string; text: string; family: string; sizePt: number }[] = [];
  for (const at of [element, ...element.querySelectorAll('*')]) {
    if (!shown(at)) continue;
    let own = '';
    for (const node of at.childNodes) if (node.nodeType === 3) own += node.nodeValue ?? '';
    if (at instanceof HTMLInputElement || at instanceof HTMLTextAreaElement) own = at.value || at.placeholder;
    own = own.replace(/\s+/g, ' ').trim();
    if (own === '') continue;
    const style = getComputedStyle(at);
    const families = style.fontFamily.split(',').map(unquote);
    let family: string | null = null;
    for (const name of families) {
      if (GENERIC.has(name.toLowerCase())) {
        family = name;
        break;
      }
      if (covers(name, own)) {
        family = name;
        break;
      }
    }
    family ??= `${families[0] ?? ''} (no face of it is loaded)`;
    const id = at.getAttribute('data-testid');
    out.push({
      where: id ? `#${id}` : `<${at.tagName.toLowerCase()}>`,
      text: own.slice(0, 60),
      family,
      sizePt: Number.parseFloat(style.fontSize),
    });
  }
  return out;
}

/** Runs on the blank page of the origin: a file of the origin as base64. */
async function fetchInPage(url: string): Promise<{ status: number; base64: string }> {
  const answer = await fetch(url, { cache: 'no-store' });
  const bytes = new Uint8Array(await answer.arrayBuffer());
  let out = '';
  for (let at = 0; at < bytes.length; at += 0x8000) out += String.fromCharCode(...bytes.subarray(at, at + 0x8000));
  return { status: answer.status, base64: btoa(out) };
}

const FONT_FILE = /\.(woff2?|ttf|otf)(?:$|[?#])/i;

export function createFonts(world: World): Fonts {
  const texts = async (target: Target): Promise<FontRun[]> => {
    const locator = await world.one(target);
    return locator.evaluate(runsInPage);
  };
  const bytesOf = async (url: string): Promise<Uint8Array | null> => {
    if (url.startsWith('data:')) {
      const comma = url.indexOf(',');
      const head = url.slice(5, comma);
      const body = url.slice(comma + 1);
      return new Uint8Array(
        head.endsWith(';base64') ? Buffer.from(body, 'base64') : Buffer.from(decodeURIComponent(body), 'latin1'),
      );
    }
    if (new URL(url).origin !== world.origin) return null;
    const blank = await world.blank();
    const answer = await blank.evaluate(fetchInPage, url);
    if (answer.status !== 200) throw new Error(`the font file ${url} is answered with ${answer.status}`);
    return new Uint8Array(Buffer.from(answer.base64, 'base64'));
  };
  return {
    texts,
    async of(target) {
      const runs = await texts(target);
      const first = runs[0];
      if (first === undefined) throw new Error(`${targetText(target)} holds no text`);
      return { family: first.family, sizePt: first.sizePt };
    },
    async faces(family) {
      const rules = await world.page.evaluate(rulesInPage, family);
      const out: Face[] = [];
      for (const rule of rules) {
        // The first source that is a file, as the browser takes the first that it can use.
        const url = rule.sources.find((s) => s.startsWith('data:') || FONT_FILE.test(s));
        const source = url === undefined ? '(no url source)' : url.startsWith('data:') ? `${url.slice(0, 40)}…` : url;
        const bytes = url === undefined ? null : await bytesOf(url);
        let codePoints: Set<number> | null = null;
        if (bytes !== null) {
          try {
            codePoints = fontCodePoints(bytes);
          } catch (error) {
            throw new Error(
              `the font file ${source} cannot be read: ${error instanceof Error ? error.message : error}`,
            );
          }
        }
        out.push({ source, unicodeRange: rule.unicodeRange, codePoints });
      }
      return out;
    },
  };
}
