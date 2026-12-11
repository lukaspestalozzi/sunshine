/**
 * The bodies of the simulated tile answers (TILE_BODY_BINDING of the seam contract, STEPS.md 4.1,
 * 4.3 and steps 15, 17, 19–22):
 *  - map tiles: an opaque white 256 × 256 px PNG (4.1);
 *  - elevation tiles on synthetic terrain: drawn from the terrain (terrain.ts) and encoded as a
 *    lossless 512 × 512 px WebP without alpha by libwebp (`@jsquash/webp`'s encoder, exact mode);
 *    a tile that touches a position without a height is answered with HTTP 500;
 *  - elevation tiles on real terrain: the rows of `spec/testdata/manifest.csv` whose sets name one
 *    of the scenario's sets, a 200 row with its file unchanged, a 404 row with 404; any other tile
 *    fails the scenario (STEPS.md 4.7) and is answered with HTTP 500;
 *  - defects (step 15), padded sizes (step 17) and changed tiles (step 19, an extra chunk that
 *    decoders skip, so the pixels stay those of the terrain).
 * Encodings are cached by their input in memory and on disk (`web/node_modules/.cache/`), so a tile
 * is encoded once per content and run. Each worker process also keeps the answers it gave, by their
 * request, up to `KEPT_ANSWERS_MAX_CHARS`: an answer is a function of its request alone, and most
 * scenarios ask for the same tiles of the same plain (change speed-up-ci-scenarios).
 */
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import type { TileBody, TileBodyRequest } from '../../../src/e2e/test-api';
import { readManifest, type Manifest } from '../../cases/engine/tiles';
import { REPO_ROOT } from './places';
import { encodePng, padPng, solidImage } from './png';
import { DEM_TILE_PX, drawTile } from './terrain';

const require = createRequire(import.meta.url);
const CACHE_DIR = join(REPO_ROOT, 'web/node_modules/.cache/sunshine-bdd-tiles');

let manifest: Manifest | undefined;
export function pinnedManifest(): Manifest {
  manifest ??= readManifest(join(REPO_ROOT, 'spec/testdata'));
  return manifest;
}

// --- WebP ------------------------------------------------------------------------------------------

type Encode = (
  data: { data: Uint8ClampedArray; width: number; height: number; colorSpace: 'srgb' },
  o: object,
) => Promise<ArrayBuffer>;
let encoder: Promise<Encode> | undefined;

/** libwebp's encoder, compiled once per worker process from the pinned `@jsquash/webp`. */
function webpEncoder(): Promise<Encode> {
  encoder ??= (async () => {
    const mod = (await import('@jsquash/webp/encode.js')) as unknown as {
      init: (m: WebAssembly.Module) => Promise<unknown>;
      default: Encode;
    };
    const dir = join(require.resolve('@jsquash/webp/encode.js'), '..', 'codec/enc');
    // The SIMD build where the engine has SIMD (Node 22 has); the scalar one gives the same file.
    let wasm: WebAssembly.Module;
    try {
      wasm = await WebAssembly.compile(readFileSync(join(dir, 'webp_enc_simd.wasm')));
    } catch {
      wasm = await WebAssembly.compile(readFileSync(join(dir, 'webp_enc.wasm')));
    }
    await mod.init(wasm);
    return mod.default;
  })();
  return encoder;
}

/** Lossless WebP of RGBA pixels (alpha all 255, so the file has no alpha). */
export async function encodeWebpLossless(rgba: Uint8Array, width: number, height: number): Promise<Uint8Array> {
  const key = createHash('sha256').update(`${width}x${height}:`).update(rgba).digest('hex');
  const file = join(CACHE_DIR, `${key}.webp`);
  if (existsSync(file)) return new Uint8Array(readFileSync(file));
  const encode = await webpEncoder();
  const out = new Uint8Array(
    await encode(
      { data: new Uint8ClampedArray(rgba.buffer, rgba.byteOffset, rgba.byteLength), width, height, colorSpace: 'srgb' },
      { lossless: 1, exact: 1, quality: 100, method: 4, alpha_compression: 0 },
    ),
  );
  mkdirSync(CACHE_DIR, { recursive: true });
  writeFileSync(file, out);
  return out;
}

const fourcc = (s: string): Uint8Array => Uint8Array.from(Buffer.from(s, 'latin1'));

function riffChunk(tag: string, payload: Uint8Array): Uint8Array {
  const pad = payload.length % 2;
  const out = new Uint8Array(8 + payload.length + pad);
  out.set(fourcc(tag), 0);
  new DataView(out.buffer).setUint32(4, payload.length, true);
  out.set(payload, 8);
  return out;
}

/**
 * A simple lossless WebP (RIFF, VP8L) rewritten in the extended format (VP8X) with extra chunks
 * after the image, which decoders skip (WebP container specification: unknown chunks). Used to
 * change a file's bytes without changing its pixels (steps 17 and 19).
 */
export function webpWithChunks(simple: Uint8Array, extra: { tag: string; payload: Uint8Array }[]): Uint8Array {
  const tag = Buffer.from(simple.subarray(12, 16)).toString('latin1');
  if (Buffer.from(simple.subarray(0, 4)).toString('latin1') !== 'RIFF' || tag !== 'VP8L') {
    throw new Error('not a simple lossless WebP');
  }
  const vp8lLen = new DataView(simple.buffer, simple.byteOffset).getUint32(16, true);
  const vp8l = simple.subarray(12, 12 + 8 + vp8lLen + (vp8lLen % 2));
  // The canvas size from the VP8L header: 14 bits width − 1, 14 bits height − 1 after the signature.
  const b = simple.subarray(21, 25);
  const bits = b[0]! | (b[1]! << 8) | (b[2]! << 16) | (b[3]! << 24);
  const w = (bits & 0x3fff) + 1;
  const h = ((bits >>> 14) & 0x3fff) + 1;
  const vp8x = new Uint8Array(10);
  vp8x[0] = 0; // no ICC, alpha, EXIF, XMP or animation
  vp8x[4] = (w - 1) & 255;
  vp8x[5] = ((w - 1) >> 8) & 255;
  vp8x[6] = ((w - 1) >> 16) & 255;
  vp8x[7] = (h - 1) & 255;
  vp8x[8] = ((h - 1) >> 8) & 255;
  vp8x[9] = ((h - 1) >> 16) & 255;
  const body = [fourcc('WEBP'), riffChunk('VP8X', vp8x), vp8l, ...extra.map((e) => riffChunk(e.tag, e.payload))];
  const size = body.reduce((s, p) => s + p.length, 0);
  const out = new Uint8Array(8 + size);
  out.set(fourcc('RIFF'), 0);
  new DataView(out.buffer).setUint32(4, size, true);
  let at = 8;
  for (const p of body) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

/** Pads a WebP to exactly `bytes` bytes with an extra chunk (step 17). RIFF chunks are of even
 *  size, so every padded file has an even size, as a whole number of KiB has. */
export function padWebp(simple: Uint8Array, bytes: number, version: number): Uint8Array {
  const chunks = [{ tag: 'VERS', payload: versionPayload(version) }];
  const need = bytes - webpWithChunks(simple, chunks).length - 8;
  if (need < 0) throw new Error(`the tile does not fit into ${bytes} bytes`);
  const padded = webpWithChunks(simple, [...chunks, { tag: 'PADD', payload: new Uint8Array(need) }]);
  if (padded.length !== bytes) throw new Error(`cannot pad the tile to exactly ${bytes} bytes (${padded.length})`);
  return padded;
}

const versionPayload = (v: number): Uint8Array =>
  Uint8Array.from(Buffer.from(`sunshine-tile-version ${v}`.padEnd(32), 'latin1'));

// --- bodies ----------------------------------------------------------------------------------------

const ok = (bytes: Uint8Array, contentType: string): TileBody => ({
  status: 200,
  contentType,
  bodyBase64: Buffer.from(bytes).toString('base64'),
});
const status = (s: 404 | 500): TileBody => ({ status: s, contentType: '', bodyBase64: '' });

const WHITE_MAP_TILE = encodePng(solidImage(256, 256, [255, 255, 255]));

/** The bytes of a tile that is no image (step 15, `an unreadable body`). */
export const UNREADABLE_BODY = Uint8Array.from(Buffer.from('this body is not an image\n', 'latin1'));

function parseKey(key: string): [number, number, number] {
  const m = /^(\d+)\/(\d+)\/(\d+)$/.exec(key);
  if (!m) throw new Error(`not a tile key: ${key}`);
  return [Number(m[1]), Number(m[2]), Number(m[3])];
}

export interface TileBodyContext {
  /** Records a failure of the scenario (STEPS.md 4.7). */
  violation(message: string): void;
}

/** The answers kept in this process, oldest first, and their size; past the limit the oldest go. */
const KEPT_ANSWERS_MAX_CHARS = 64 * 1024 * 1024;
const keptAnswers = new Map<string, TileBody>();
let keptChars = 0;

/** The answer to a tile request. An answer that recorded a violation is not kept, so that each
 *  request of such a tile records it again. */
export async function tileBody(req: TileBodyRequest, ctx: TileBodyContext): Promise<TileBody> {
  const key = JSON.stringify(req);
  const kept = keptAnswers.get(key);
  if (kept) return kept;
  let violated = false;
  const body = await makeTileBody(req, {
    violation: (m) => {
      violated = true;
      ctx.violation(m);
    },
  });
  if (!violated && body.bodyBase64.length <= KEPT_ANSWERS_MAX_CHARS) {
    keptAnswers.set(key, body);
    keptChars += body.bodyBase64.length;
    for (const [k, b] of keptAnswers) {
      if (keptChars <= KEPT_ANSWERS_MAX_CHARS) break;
      keptAnswers.delete(k);
      keptChars -= b.bodyBase64.length;
    }
  }
  return body;
}

async function makeTileBody(req: TileBodyRequest, ctx: TileBodyContext): Promise<TileBody> {
  const [z, x, y] = parseKey(req.key);
  if (req.kind === 'map') return mapTileBody(req);
  const d = req.defect;
  if (d === 'unreadable-body') return ok(UNREADABLE_BODY, 'image/webp');
  if (d === 'undecodable-file') {
    // A valid PNG image, no WebP: libwebp cannot decode it (ELEV-2).
    return ok(encodePng(solidImage(DEM_TILE_PX, DEM_TILE_PX, [128, 0, 0])), 'image/webp');
  }
  let file: Uint8Array;
  if ('pinned' in req.terrain) {
    const row = pinnedManifest().rows.get(req.key);
    if (!row || !row.sets.some((s) => (req.terrain as { pinned: string[] }).pinned.includes(s))) {
      ctx.violation(
        `the app requested the elevation tile ${req.key}, which is outside the pinned set(s) ` +
          `${req.terrain.pinned.join(', ')} (STEPS.md 4.3, 4.7)`,
      );
      return status(500);
    }
    if (row.status === 404) return status(404);
    file = new Uint8Array(readFileSync(join(pinnedManifest().tileDir, `${req.key}.webp`)));
    if (d === null && req.fileKiB === null && req.version === 0) return ok(file, 'image/webp');
    if (d !== null) throw new Error('a defect other than an unreadable body or an undecodable file on real terrain');
  } else {
    const size = d !== null && typeof d === 'object' && 'imagePx' in d ? d.imagePx : [DEM_TILE_PX, DEM_TILE_PX];
    if (size[0] !== size[1]) throw new Error('an elevation tile image of a size that is not square');
    const rgba = drawTile(req.terrain, z, x, y, size[0]);
    if (rgba === null) return status(500);
    if (d !== null && typeof d === 'object' && 'topLeftHeightM' in d) {
      const q = Math.round((d.topLeftHeightM + 32768) * 256);
      rgba.set([(q >> 16) & 255, (q >> 8) & 255, q & 255, 255], 0);
    }
    file = await encodeWebpLossless(rgba, size[0]!, size[1]!);
  }
  if (req.fileKiB !== null) return ok(padWebp(file, req.fileKiB * 1024, req.version), 'image/webp');
  if (req.version !== 0)
    return ok(webpWithChunks(file, [{ tag: 'VERS', payload: versionPayload(req.version) }]), 'image/webp');
  return ok(file, 'image/webp');
}

function mapTileBody(req: TileBodyRequest): TileBody {
  const d = req.defect;
  if (d === 'unreadable-body') return ok(UNREADABLE_BODY, 'image/png');
  if (d === 'undecodable-file') {
    // A PNG signature and header with a broken image stream: a file that no decoder decodes.
    const png = encodePng(solidImage(256, 256, [255, 255, 255]));
    const broken = png.slice();
    broken.fill(0, 41, Math.min(broken.length - 12, 80));
    return ok(broken, 'image/png');
  }
  let png = WHITE_MAP_TILE;
  if (d !== null && typeof d === 'object' && 'imagePx' in d)
    png = encodePng(solidImage(d.imagePx[0], d.imagePx[1], [255, 255, 255]));
  if (req.version !== 0)
    png = encodePng(solidImage(256, 256, [255, 255, 255]), { 'sunshine-tile-version': String(req.version) });
  if (req.fileKiB !== null) png = padPng(png, req.fileKiB * 1024);
  return ok(png, 'image/png');
}
