/**
 * Step 232: which characters the font files of a family map to a glyph of their own, read from the
 * files' character maps (the `cmap` table) as the website serves them: TrueType and OpenType files,
 * WOFF (zlib) and WOFF2 (Brotli; `cmap` is never transformed). A face applies only to the
 * characters of its `unicode-range`.
 *
 * Step 233: the names of the symbols of a Material Symbols set, read from the set's SVG package in
 * `node_modules` (`@material-symbols/svg-<weight>/<style>/<name>.svg`).
 */
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { brotliDecompressSync, inflateSync } from 'node:zlib';
import { REPO_ROOT } from './places';

/** The tables of a font file, by tag. */
export function fontTables(bytes: Uint8Array): Map<string, Uint8Array> {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const tag = (o: number): string => String.fromCharCode(bytes[o]!, bytes[o + 1]!, bytes[o + 2]!, bytes[o + 3]!);
  const sig = tag(0);
  const out = new Map<string, Uint8Array>();
  if (sig === 'wOFF') {
    const n = v.getUint16(12);
    for (let i = 0; i < n; i += 1) {
      const r = 44 + i * 20;
      const offset = v.getUint32(r + 4);
      const comp = v.getUint32(r + 8);
      const orig = v.getUint32(r + 12);
      const data = bytes.subarray(offset, offset + comp);
      out.set(tag(r), comp < orig ? new Uint8Array(inflateSync(data)) : data);
    }
    return out;
  }
  if (sig === 'wOF2') {
    const n = v.getUint16(12);
    const compressedSize = v.getUint32(20);
    let at = 48;
    const base128 = (): number => {
      let r = 0;
      for (let i = 0; i < 5; i += 1) {
        const b = bytes[at++]!;
        r = r * 128 + (b & 0x7f);
        if ((b & 0x80) === 0) return r;
      }
      throw new Error('a bad UIntBase128 in a WOFF2 file');
    };
    const dir: { tag: string; length: number }[] = [];
    for (let i = 0; i < n; i += 1) {
      const flags = bytes[at++]!;
      const idx = flags & 0x3f;
      let t: string;
      if (idx === 63) {
        t = tag(at);
        at += 4;
      } else t = WOFF2_TAGS[idx]!;
      const version = (flags >> 6) & 3;
      const orig = base128();
      const transformed = t === 'glyf' || t === 'loca' ? version !== 3 : version !== 0;
      const length = transformed ? base128() : orig;
      dir.push({ tag: t, length });
    }
    if (sigFlavourIsCollection(v)) throw new Error('a WOFF2 font collection: not read by the definitions');
    const data = new Uint8Array(brotliDecompressSync(bytes.subarray(at, at + compressedSize)));
    let off = 0;
    for (const d of dir) {
      out.set(d.tag, data.subarray(off, off + d.length));
      off += d.length;
    }
    return out;
  }
  // TrueType or OpenType.
  const n = v.getUint16(4);
  for (let i = 0; i < n; i += 1) {
    const r = 12 + i * 16;
    out.set(tag(r), bytes.subarray(v.getUint32(r + 8), v.getUint32(r + 8) + v.getUint32(r + 12)));
  }
  return out;
}

const sigFlavourIsCollection = (v: DataView): boolean => v.getUint32(4) === 0x74746366; // 'ttcf'

/** The known tags of WOFF2's table directory, by index. */
const WOFF2_TAGS = (
  'cmap head hhea hmtx maxp name OS/2 post cvt_ fpgm glyf loca prep CFF_ VORG EBDT EBLC gasp hdmx kern LTSH PCLT VDMX ' +
  'vhea vmtx BASE GDEF GPOS GSUB EBSC JSTF MATH CBDT CBLC COLR CPAL SVG_ sbix acnt avar bdat bloc bsln cvar fdsc feat ' +
  'fmtx fvar gvar hsty just lcar mort morx opbd prop trak Zapf Silf Glat Gloc Feat Sill'
)
  .split(' ')
  .map((t) => t.replace('_', ' '));

/** A lookup of a code point's glyph id in the Unicode subtables of a `cmap` table (0: none). */
export function cmapLookup(cmap: Uint8Array): (cp: number) => number {
  const v = new DataView(cmap.buffer, cmap.byteOffset, cmap.byteLength);
  const n = v.getUint16(2);
  const subtables: ((cp: number) => number)[] = [];
  const seen = new Set<number>();
  for (let i = 0; i < n; i += 1) {
    const platform = v.getUint16(4 + i * 8);
    const encoding = v.getUint16(6 + i * 8);
    const offset = v.getUint32(8 + i * 8);
    const unicode = platform === 0 || (platform === 3 && (encoding === 1 || encoding === 10));
    if (!unicode || seen.has(offset)) continue;
    seen.add(offset);
    const f = subtable(v, offset);
    if (f) subtables.push(f);
  }
  return (cp) => {
    for (const f of subtables) {
      const g = f(cp);
      if (g !== 0) return g;
    }
    return 0;
  };
}

function subtable(v: DataView, o: number): ((cp: number) => number) | null {
  const format = v.getUint16(o);
  if (format === 0) return (cp) => (cp < 256 ? v.getUint8(o + 6 + cp) : 0);
  if (format === 6) {
    const first = v.getUint16(o + 6);
    const count = v.getUint16(o + 8);
    return (cp) => (cp >= first && cp < first + count ? v.getUint16(o + 10 + (cp - first) * 2) : 0);
  }
  if (format === 4) {
    const segX2 = v.getUint16(o + 6);
    const ends = o + 14;
    const starts = ends + segX2 + 2;
    const deltas = starts + segX2;
    const ranges = deltas + segX2;
    return (cp) => {
      if (cp > 0xffff) return 0;
      for (let s = 0; s < segX2 / 2; s += 1) {
        if (v.getUint16(ends + s * 2) < cp) continue;
        const start = v.getUint16(starts + s * 2);
        if (start > cp) return 0;
        const delta = v.getUint16(deltas + s * 2);
        const ro = v.getUint16(ranges + s * 2);
        if (ro === 0) return (cp + delta) & 0xffff;
        const g = v.getUint16(ranges + s * 2 + ro + (cp - start) * 2);
        return g === 0 ? 0 : (g + delta) & 0xffff;
      }
      return 0;
    };
  }
  if (format === 12 || format === 13) {
    const groups = v.getUint32(o + 12);
    return (cp) => {
      for (let g = 0; g < groups; g += 1) {
        const r = o + 16 + g * 12;
        const start = v.getUint32(r);
        const end = v.getUint32(r + 4);
        if (cp >= start && cp <= end) return format === 12 ? v.getUint32(r + 8) + (cp - start) : v.getUint32(r + 8);
      }
      return 0;
    };
  }
  return null;
}

/** A CSS `unicode-range` as a test of a code point; empty or absent: every code point. */
export function unicodeRange(text: string): (cp: number) => boolean {
  const parts = text
    .split(',')
    .map((s) => s.trim())
    .filter((s) => s !== '');
  if (parts.length === 0) return () => true;
  const ranges = parts.map((p) => {
    const m = /^U\+([0-9A-F?]+)(?:-([0-9A-F]+))?$/i.exec(p);
    if (!m) throw new Error(`not a unicode-range: ${p}`);
    if (m[1]!.includes('?'))
      return [parseInt(m[1]!.replace(/\?/g, '0'), 16), parseInt(m[1]!.replace(/\?/g, 'F'), 16)] as const;
    const a = parseInt(m[1]!, 16);
    return [a, m[2] ? parseInt(m[2], 16) : a] as const;
  });
  return (cp) => ranges.some(([a, b]) => cp >= a && cp <= b);
}

/** The first `url(…)` of a `src` descriptor: the file the browser loads (`local()` is not shipped). */
export function firstUrl(src: string): string | null {
  const m = /url\(\s*(?:"([^"]*)"|'([^']*)'|([^)\s]*))\s*\)/.exec(src);
  return m ? (m[1] ?? m[2] ?? m[3] ?? null) : null;
}

/** The characters of `text` (code points) that no face maps to a glyph. */
export async function glyphCoverage(
  faces: { src: string; base: string; unicodeRange: string }[],
  text: string,
): Promise<string[]> {
  const maps: { covers: (cp: number) => boolean; glyph: (cp: number) => number }[] = [];
  for (const f of faces) {
    const url = firstUrl(f.src);
    if (!url) continue;
    const res = await fetch(new URL(url, f.base));
    if (res.status !== 200) throw new Error(`the font file ${url} is answered with HTTP ${res.status}`);
    const cmap = fontTables(new Uint8Array(await res.arrayBuffer())).get('cmap');
    if (!cmap) throw new Error(`the font file ${url} has no character map`);
    maps.push({ covers: unicodeRange(f.unicodeRange), glyph: cmapLookup(cmap) });
  }
  if (maps.length === 0) throw new Error('no face of the family has a font file');
  return [...new Set([...text])].filter(
    (c) => !maps.some((m) => m.covers(c.codePointAt(0)!) && m.glyph(c.codePointAt(0)!) !== 0),
  );
}

const names = new Map<string, Set<string>>();

/** The symbol names of a Material Symbols set (`Material Symbols Rounded` and so on). */
export function materialSymbolNames(set: string): Set<string> {
  const cached = names.get(set);
  if (cached) return cached;
  const m = /^Material Symbols (Outlined|Rounded|Sharp)$/.exec(set);
  if (!m) throw new Error(`the definitions know no symbol names of the set "${set}"`);
  const style = m[1]!.toLowerCase();
  const out = new Set<string>();
  for (const nm of [
    join(REPO_ROOT, 'web', 'node_modules', '@material-symbols'),
    join(REPO_ROOT, 'node_modules', '@material-symbols'),
  ]) {
    if (!existsSync(nm)) continue;
    for (const pkg of readdirSync(nm).filter((p) => p.startsWith('svg-'))) {
      const dir = join(nm, pkg, style);
      if (!existsSync(dir)) continue;
      for (const f of readdirSync(dir)) if (f.endsWith('.svg')) out.add(f.slice(0, -4).replace(/-fill$/, ''));
    }
  }
  if (out.size === 0) {
    throw new Error(
      `the definitions read the names of ${set} from @material-symbols/svg-<weight>/${style}/ in node_modules, and it is not installed`,
    );
  }
  names.set(set, out);
  return out;
}
