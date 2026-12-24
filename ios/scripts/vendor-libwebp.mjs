#!/usr/bin/env node
// The vendored libwebp of design D1: the sources that the elevation tiles' decoder and the test
// harness's lossless encoder need, copied unchanged from one commit of upstream into
// ios/Vendor/libwebp/, with VENDOR.json, which holds the tag, the commit and the SHA-256 of every
// file. Trust-critical (QA-8): VENDOR.json is a pin.
//
//   node ios/scripts/vendor-libwebp.mjs --check [--root <repository>]
//   node ios/scripts/vendor-libwebp.mjs --fetch [--from <a clone of libwebp>] [--root <repository>]
//
// --check fails when a vendored file is missing, extra or changed, when VENDOR.json names another
//   tag, commit or file list than this script, or when a shim differs from what --fetch writes.
//   It needs no network and is part of `run.mjs setup` and `run.mjs style`.
// --fetch writes the vendored files, VENDOR.json and the shims from the pinned commit, which it
//   fetches with git (the commit's id covers every byte), or takes from a local clone.
//
// The shims: SwiftPM compiles only sources inside a target's own folder. So each vendored .c file
// has a one-line file in ios/Sources/CWebPDecoder/ or ios/Sources/CWebPEncoder/ that includes it.
// Which file belongs to which target is upstream's own split (makefile.unix: DEC, DSP_DEC and
// UTILS_DEC are the decoder; ENC, DSP_ENC, UTILS_ENC and sharpyuv are the encoder).
//
// Left out, because no build of ours compiles them: the MIPS and MSA files, and the AVX2 files (a
// build for x86_64h or with -mavx2 would need them). The SSE4.1 files stay: clang builds for an
// x86_64 Mac with SSE4.1 on.
//
// Exit codes: 0 fine, 1 findings, one per line, 2 the command could not run.

import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { parseArgs, run, UsageError } from '../../tools/spec/lib/cli.mjs';

export const PIN = {
  name: 'libwebp',
  url: 'https://github.com/webmproject/libwebp',
  tag: 'v1.6.0',
  commit: '4fa21912338357f89e4fd51cf2368325b59e9bd9',
};
export const VENDOR_DIR = 'ios/Vendor/libwebp';
export const VENDOR_JSON = `${VENDOR_DIR}/VENDOR.json`;

const dsp = (names) => names.map((n) => `src/dsp/${n}.c`);
const variants = (base, ...kinds) => [base, ...kinds.map((k) => `${base}_${k}`)];

/** The .c files of each target, by upstream's lists. */
export const SOURCES = {
  CWebPDecoder: [
    ...['alpha', 'buffer', 'frame', 'idec', 'io', 'quant', 'tree', 'vp8', 'vp8l', 'webp'].map((n) => `src/dec/${n}_dec.c`),
    ...dsp([
      ...variants('alpha_processing', 'neon', 'sse2', 'sse41'),
      'cpu',
      ...variants('dec', 'neon', 'sse2', 'sse41'),
      'dec_clip_tables',
      ...variants('filters', 'neon', 'sse2'),
      ...variants('lossless', 'neon', 'sse2', 'sse41'),
      ...variants('rescaler', 'neon', 'sse2'),
      ...variants('upsampling', 'neon', 'sse2', 'sse41'),
      ...variants('yuv', 'neon', 'sse2', 'sse41'),
    ]),
    ...['bit_reader_utils', 'color_cache_utils', 'filters_utils', 'huffman_utils', 'palette', 'quant_levels_dec_utils', 'random_utils', 'rescaler_utils', 'thread_utils', 'utils'].map((n) => `src/utils/${n}.c`),
  ],
  CWebPEncoder: [
    ...['alpha', 'analysis', 'backward_references_cost', 'backward_references', 'config', 'cost', 'filter', 'frame', 'histogram', 'iterator', 'near_lossless', 'picture_csp', 'picture', 'picture_psnr', 'picture_rescale', 'picture_tools', 'predictor', 'quant', 'syntax', 'token', 'tree', 'vp8l', 'webp'].map((n) => `src/enc/${n}_enc.c`),
    ...dsp([
      ...variants('cost', 'neon', 'sse2'),
      ...variants('enc', 'neon', 'sse2', 'sse41'),
      ...variants('lossless_enc', 'neon', 'sse2', 'sse41'),
      ...variants('ssim', 'sse2'),
    ]),
    ...['bit_writer_utils', 'huffman_encode_utils', 'quant_levels_utils'].map((n) => `src/utils/${n}.c`),
    ...variants('sharpyuv/sharpyuv', 'cpu', 'csp', 'dsp', 'gamma', 'neon', 'sse2').map((n) => `${n}.c`),
  ],
};

/** The headers that those files include, and the licence. */
export const OTHERS = [
  'COPYING',
  'PATENTS',
  ...['alphai', 'common', 'vp8', 'vp8i', 'vp8li', 'webpi'].map((n) => `src/dec/${n}_dec.h`),
  ...['common_sse2', 'common_sse41', 'cpu', 'dsp', 'lossless', 'lossless_common', 'neon', 'quant', 'yuv'].map((n) => `src/dsp/${n}.h`),
  ...['backward_references', 'cost', 'histogram', 'vp8i', 'vp8li'].map((n) => `src/enc/${n}_enc.h`),
  ...['bit_reader_inl_utils', 'bit_reader_utils', 'bit_writer_utils', 'color_cache_utils', 'endian_inl_utils', 'filters_utils', 'huffman_encode_utils', 'huffman_utils', 'palette', 'quant_levels_dec_utils', 'quant_levels_utils', 'random_utils', 'rescaler_utils', 'thread_utils', 'utils'].map((n) => `src/utils/${n}.h`),
  ...['decode', 'encode', 'format_constants', 'mux_types', 'types'].map((n) => `src/webp/${n}.h`),
  ...['sharpyuv', 'sharpyuv_cpu', 'sharpyuv_csp', 'sharpyuv_dsp', 'sharpyuv_gamma'].map((n) => `sharpyuv/${n}.h`),
];

/** Every vendored file, sorted. */
export const FILES = [...SOURCES.CWebPDecoder, ...SOURCES.CWebPEncoder, ...OTHERS].sort();

const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');

/** The shims of both targets: a map from the path in the repository to the text. */
export function shims() {
  const out = new Map();
  for (const [target, sources] of Object.entries(SOURCES)) {
    for (const file of sources) {
      out.set(`ios/Sources/${target}/${path.posix.basename(file)}`, `// Written by ios/scripts/vendor-libwebp.mjs; not edited by hand.\n#include "../../Vendor/libwebp/${file}"\n`);
    }
  }
  return out;
}

function filesUnder(dir, prefix = '') {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? filesUnder(path.join(dir, e.name), `${prefix}${e.name}/`) : [`${prefix}${e.name}`]));
}

/** What --check finds in a repository, one text per finding. */
export function check(root) {
  const findings = [];
  const read = (file) => (existsSync(path.join(root, file)) ? readFileSync(path.join(root, file)) : null);
  const json = read(VENDOR_JSON);
  if (json === null) return [`${VENDOR_JSON}: missing: run node ios/scripts/vendor-libwebp.mjs --fetch`];
  let vendor;
  try {
    vendor = JSON.parse(json.toString('utf8'));
  } catch (e) {
    return [`${VENDOR_JSON}: not JSON: ${e.message}`];
  }
  for (const key of ['name', 'url', 'tag', 'commit']) {
    if (vendor[key] !== PIN[key]) findings.push(`${VENDOR_JSON}: ${key} is ${JSON.stringify(vendor[key])}, the pin of vendor-libwebp.mjs is ${JSON.stringify(PIN[key])}`);
  }
  const hashes = vendor.files ?? {};
  const wanted = new Set(FILES);
  for (const file of FILES) {
    const bytes = read(`${VENDOR_DIR}/${file}`);
    if (hashes[file] === undefined) findings.push(`${VENDOR_JSON}: no SHA-256 of ${file}`);
    if (bytes === null) findings.push(`${VENDOR_DIR}/${file}: missing`);
    else if (hashes[file] !== undefined && sha256(bytes) !== hashes[file]) findings.push(`${VENDOR_DIR}/${file}: its SHA-256 is ${sha256(bytes)}, VENDOR.json has ${hashes[file]}: vendored files are never edited`);
  }
  for (const file of Object.keys(hashes)) if (!wanted.has(file)) findings.push(`${VENDOR_JSON}: names ${file}, which is no vendored file`);
  for (const file of filesUnder(path.join(root, VENDOR_DIR))) {
    if (file !== 'VENDOR.json' && !wanted.has(file)) findings.push(`${VENDOR_DIR}/${file}: not a file that vendor-libwebp.mjs names`);
  }
  const texts = shims();
  for (const [file, text] of texts) {
    const bytes = read(file);
    if (bytes === null) findings.push(`${file}: missing: --fetch writes it`);
    else if (bytes.toString('utf8') !== text) findings.push(`${file}: differs from what --fetch writes`);
  }
  for (const target of Object.keys(SOURCES)) {
    for (const file of filesUnder(path.join(root, 'ios/Sources', target))) {
      if (file.endsWith('.c') && !texts.has(`ios/Sources/${target}/${file}`)) findings.push(`ios/Sources/${target}/${file}: a shim of no vendored file`);
    }
  }
  return findings;
}

/** Writes the vendored files, VENDOR.json and the shims from a clone that holds the commit. */
export function vendor(root, clone) {
  const git = (...args) => execFileSync('git', ['-C', clone, ...args], { maxBuffer: 1 << 28 });
  const commit = git('rev-parse', `${PIN.commit}^{commit}`).toString().trim();
  if (commit !== PIN.commit) throw new Error(`the clone gives ${commit} for ${PIN.commit}`);
  rmSync(path.join(root, VENDOR_DIR), { recursive: true, force: true });
  const files = {};
  const put = (file, bytes) => {
    mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    writeFileSync(path.join(root, file), bytes);
  };
  for (const file of FILES) {
    const bytes = git('show', `${PIN.commit}:${file}`);
    files[file] = sha256(bytes);
    put(`${VENDOR_DIR}/${file}`, bytes);
  }
  put(VENDOR_JSON, `${JSON.stringify({ ...PIN, files }, null, 2)}\n`);
  for (const target of Object.keys(SOURCES)) {
    const dir = path.join(root, 'ios/Sources', target);
    for (const file of filesUnder(dir)) if (file.endsWith('.c')) rmSync(path.join(dir, file));
  }
  for (const [file, text] of shims()) put(file, text);
  return Object.keys(files).length;
}

function fetchClone() {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'libwebp-'));
  const git = (...args) => execFileSync('git', ['-C', dir, ...args], { stdio: ['ignore', 'ignore', 'inherit'] });
  git('init', '--quiet');
  git('fetch', '--quiet', '--depth', '1', PIN.url, PIN.commit);
  return dir;
}

async function main(argv) {
  const args = parseArgs(argv, { flags: ['check', 'fetch'], values: ['from'] });
  if (Boolean(args.check) === Boolean(args.fetch)) throw new UsageError('one of --check and --fetch');
  if (args.fetch) {
    const clone = args.from ? path.resolve(args.from) : fetchClone();
    try {
      const n = vendor(args.root, clone);
      console.log(`vendor-libwebp: ${n} files of ${PIN.name} ${PIN.tag} (${PIN.commit}) written to ${VENDOR_DIR}`);
    } finally {
      if (!args.from) rmSync(clone, { recursive: true, force: true });
    }
    return 0;
  }
  const findings = check(args.root);
  for (const f of findings) console.log(f);
  if (findings.length) return 1;
  console.log(`vendor-libwebp: ${FILES.length} files of ${PIN.name} ${PIN.tag} are as vendored`);
  return 0;
}

run(main, import.meta.url);
