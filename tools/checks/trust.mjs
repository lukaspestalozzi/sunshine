#!/usr/bin/env node
// The trust-critical files of QA-8: checks the list in docs/trust-critical-files.md and lists,
// for a pull request, the trust-critical files and the scenarios it changes. Trust-critical
// (QA-8) itself.
//
//   node tools/checks/trust.mjs --check [--root <repository>]
//   node tools/checks/trust.mjs --list [--root <repository>]
//   node tools/checks/trust.mjs --changed --base <ref> [--max-bytes <n>] [--root <repository>]
//
// --check fails when
//   - docs/trust-critical-files.md is missing or its list cannot be read (the format is in the
//     file itself);
//   - a listed glob matches no file;
//   - a file of a kind that can be told from its path is not listed (derivedKind below): the CI
//     configuration, scripts/verify-local.sh, tools/spec/**, tools/checks/**, openspec/STEPS.md,
//     the agents' settings and hook, the files that pin tools and dependencies, the list itself;
//   - a kind that every platform adds (PLATFORM_KINDS) has no row for a platform, or still reads
//     "added by the platform's generation" although the platform's folder exists.
//   It reads the files of the working tree that git tracks or would track, so that it gives the
//   same verdict before and after a commit.
// --list prints every file that the list names, one per line.
// --changed prints, as Markdown for a CI job summary, the trust-critical files and the scenarios
//   (capability and name; added, changed, removed) that HEAD changes against its merge base with
//   the base. A file counts when the list of HEAD or of the merge base names it, or its kind can
//   be told from its path. Paths, names and tags stand in backticks (STEPS.md 2.7). With
//   --max-bytes the table of scenarios ends where the text would grow beyond n bytes, and says
//   how many rows are left out (a job summary holds 1 MiB a step).
//
// Exit codes: 0 the check passed, or the listing is printed; 1 findings of --check, one per line;
// 2 the command could not run (usage, no git repository, an unknown base).

import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { parseArgs, run, UsageError } from '../spec/lib/cli.mjs';
import { isSeparatorRow, splitTableRow } from '../spec/lib/markdown.mjs';
import { parseSpec } from '../spec/lib/spec-file.mjs';
import { blob, compareTrees, GitError, mergeBases, treeFiles, workingFiles } from './lib/git.mjs';
import { isGlob, matcher } from './lib/glob.mjs';
import { code, table } from './lib/markdown.mjs';

export const LIST_FILE = 'docs/trust-critical-files.md';
export const LIST_HEADING = '## The list';
export const MARKER = "added by the platform's generation";
export const PLATFORMS = ['web', 'android', 'ios'];
/** The kinds of QA-8 that each platform's generation adds; a row's kind starts with one of them. */
export const PLATFORM_KINDS = ['Step definitions', 'Case runner', 'Report writer', 'Test configuration'];

const PIN_NAMES = new Set([
  // Node
  'package.json', 'pnpm-lock.yaml', 'pnpm-workspace.yaml', 'package-lock.json', 'npm-shrinkwrap.json', 'yarn.lock', '.npmrc', '.nvmrc', '.node-version',
  // any
  '.tool-versions', 'mise.toml', '.mise.toml',
  // Gradle
  'gradlew', 'gradlew.bat', 'gradle-wrapper.properties', 'gradle-wrapper.jar', 'build.gradle', 'build.gradle.kts', 'settings.gradle', 'settings.gradle.kts', 'gradle.properties', 'verification-metadata.xml',
  // Swift and Xcode
  'Package.swift', 'Package.resolved', 'Podfile', 'Podfile.lock', 'Cartfile', 'Cartfile.resolved', 'Mintfile', 'Gemfile', 'Gemfile.lock', 'Brewfile', 'Brewfile.lock.json', '.ruby-version', '.xcode-version', '.swift-version',
]);
const PIN_PATTERNS = [/\.versions\.toml$/, /\.lockfile$/];

/**
 * The kind of QA-8 that a path shows by itself, or null. This is a floor, not the whole list: a
 * step definition, a case runner or a report writer cannot be told from its path, and the
 * platform's generation lists them.
 */
export function derivedKind(file) {
  if (file.startsWith('.github/')) return 'the CI configuration';
  if (file === 'scripts/verify-local.sh') return 'the local check script';
  if (file.startsWith('tools/spec/')) return 'a check, or what produces the runnable scenarios';
  if (file.startsWith('tools/checks/')) return 'a check';
  if (file === 'openspec/STEPS.md') return 'the step vocabulary';
  if (file === LIST_FILE) return 'the list of trust-critical files';
  if (file === '.mcp.json' || (file.startsWith('.claude/') && !file.startsWith('.claude/skills/'))) return "the agents' settings and session hook";
  if (file === 'spec' || file.startsWith('spec/')) return null; // the product owner's; the lock guards it
  const name = file.slice(file.lastIndexOf('/') + 1);
  if (PIN_NAMES.has(name) || PIN_PATTERNS.some((re) => re.test(name))) return 'a file that pins tools and dependencies';
  return null;
}

/**
 * Reads the list from the text of docs/trust-critical-files.md: the tables under `## The list`,
 * up to the next heading of level 2. A row is `| Paths | Kind | Platform |`: Paths holds one or
 * more globs, each in backticks, separated by commas, or the words of MARKER; Platform is
 * `shared` or a platform. Returns { rows: [{ line, globs, marker, kind, platform }], problems }.
 */
export function parseList(text) {
  const rows = [];
  const problems = [];
  const lines = text.split('\n');
  const start = lines.indexOf(LIST_HEADING);
  if (start < 0) return { rows, problems: [`the heading \`${LIST_HEADING}\` is missing`] };
  for (let i = start + 1; i < lines.length && !lines[i].startsWith('## '); i++) {
    if (!lines[i].trimStart().startsWith('|')) continue;
    const cells = splitTableRow(lines[i]);
    const where = `line ${i + 1}`;
    if (!cells) {
      problems.push(`${where}: a table line starts and ends with \`|\``);
      continue;
    }
    if (isSeparatorRow(cells) || cells[0] === 'Paths') continue;
    if (cells.length !== 3) {
      problems.push(`${where}: a row has three cells: Paths, Kind, Platform`);
      continue;
    }
    const [paths, kind, platform] = cells;
    if (platform !== 'shared' && !PLATFORMS.includes(platform)) problems.push(`${where}: the platform is \`shared\`, ${PLATFORMS.map((p) => `\`${p}\``).join(' or ')}, found "${platform}"`);
    if (kind === '') problems.push(`${where}: the kind is empty`);
    if (paths === MARKER) {
      if (platform === 'shared') problems.push(`${where}: only a platform's row may read "${MARKER}"`);
      rows.push({ line: i + 1, globs: [], marker: true, kind, platform });
      continue;
    }
    const globs = [...paths.matchAll(/`([^`]+)`/g)].map((m) => m[1]);
    if (globs.length === 0 || paths.replace(/`[^`]+`/g, '').replace(/[,\s]/g, '') !== '') {
      problems.push(`${where}: Paths holds globs in backticks, separated by commas, or the words "${MARKER}"; found "${paths}"`);
      continue;
    }
    for (const g of globs) if (!isGlob(g)) problems.push(`${where}: \`${g}\` is no glob (tools/checks/lib/glob.mjs)`);
    rows.push({ line: i + 1, globs: globs.filter(isGlob), marker: false, kind, platform });
  }
  if (rows.length === 0 && problems.length === 0) problems.push(`no row under \`${LIST_HEADING}\``);
  return { rows, problems };
}

/** The check of the list against the files of a repository. Returns { findings, rows, listed }. */
export function trustCheck(root) {
  const findings = [];
  const file = path.join(root, LIST_FILE);
  if (!existsSync(file)) return { findings: [`${LIST_FILE}: the file is missing (QA-8, GEN-10)`], rows: [], listed: [] };
  const { rows, problems } = parseList(readFileSync(file, 'utf8'));
  for (const p of problems) findings.push(`${LIST_FILE}: ${p}`);
  const files = workingFiles(root);
  const globs = rows.flatMap((r) => r.globs.map((g) => ({ glob: g, row: r })));
  const matchers = globs.map(({ glob, row }) => ({ glob, row, test: matcher([glob]) }));
  for (const m of matchers) {
    if (!files.some(m.test)) findings.push(`${LIST_FILE}:${m.row.line}: the glob \`${m.glob}\` matches no file`);
  }
  const listed = files.filter((f) => matchers.some((m) => m.test(f)));
  const listedSet = new Set(listed);
  for (const f of files) {
    const kind = derivedKind(f);
    if (kind !== null && !listedSet.has(f)) findings.push(`${f}: not listed in ${LIST_FILE}; it is ${kind} (QA-8)`);
  }
  for (const platform of PLATFORMS) {
    const exists = files.some((f) => f.startsWith(`${platform}/`));
    for (const kind of PLATFORM_KINDS) {
      const own = rows.filter((r) => r.platform === platform && r.kind.startsWith(kind));
      if (own.length === 0) findings.push(`${LIST_FILE}: no row of the kind "${kind}" for ${platform}; every platform lists it, or reads "${MARKER}" until its folder exists`);
      else if (exists && own.every((r) => r.marker)) findings.push(`${LIST_FILE}:${own[0].line}: the folder ${platform}/ exists, but the kind "${kind}" of ${platform} still reads "${MARKER}": list its paths`);
    }
  }
  return { findings, rows, listed };
}

// --- the listing for a pull request -------------------------------------------------------------

const SPEC_FILE = /^openspec\/specs\/([^/]+)\/spec\.md$/;

/** The scenarios of a capability spec's text: Map of name -> [{ requirement, tags, steps }]. */
function scenariosOf(text, capability) {
  const out = new Map();
  if (text === null) return out;
  for (const sc of parseSpec(text, { file: `openspec/specs/${capability}/spec.md`, capability }).scenarios) {
    const entry = {
      requirement: sc.requirement ? sc.requirement.name : '',
      tags: sc.tagLine ?? '',
      steps: JSON.stringify(sc.steps.map((s) => [s.keyword, s.text, s.table.map((r) => r.raw)])),
    };
    out.set(sc.name, [...(out.get(sc.name) ?? []), entry]);
  }
  return out;
}

/**
 * The scenarios that differ between two commits' openspec/specs/. A scenario is its capability
 * and name; it is changed when its requirement, its tag line or a step (keyword, text, data
 * table) differs. Returns [{ capability, name, change, what, tags, tagsBefore }], sorted.
 */
export function changedScenarios(root, base, head, baseFiles, headFiles) {
  const out = [];
  const capabilities = new Set();
  for (const files of [baseFiles, headFiles]) for (const f of files.keys()) if (SPEC_FILE.test(f)) capabilities.add(SPEC_FILE.exec(f)[1]);
  for (const capability of [...capabilities].sort()) {
    const file = `openspec/specs/${capability}/spec.md`;
    const b = baseFiles.get(file);
    const h = headFiles.get(file);
    if (b && h && b.oid === h.oid) continue;
    const text = (commit, entry) => {
      const data = entry ? blob(root, commit, file) : null;
      return data === null ? null : data.toString('utf8');
    };
    const before = scenariosOf(text(base, b), capability);
    const after = scenariosOf(text(head, h), capability);
    for (const [name, list] of after) {
      const old = before.get(name);
      const tags = list.map((e) => e.tags).join(' | ');
      if (!old) out.push({ capability, name, change: 'added', tags });
      else if (JSON.stringify(old) !== JSON.stringify(list)) {
        const what = ['requirement', 'tags', 'steps'].filter((k) => JSON.stringify(old.map((e) => e[k])) !== JSON.stringify(list.map((e) => e[k])));
        out.push({ capability, name, change: 'changed', what, tags, tagsBefore: old.map((e) => e.tags).join(' | ') });
      }
    }
    for (const [name, list] of before) if (!after.has(name)) out.push({ capability, name, change: 'removed', tags: list.map((e) => e.tags).join(' | ') });
  }
  const order = { added: 0, changed: 1, removed: 2 };
  return out.sort((x, y) => (x.capability < y.capability ? -1 : x.capability > y.capability ? 1 : order[x.change] - order[y.change] || (x.name < y.name ? -1 : x.name > y.name ? 1 : 0)));
}

/** What HEAD changes against its merge base with a base: { head, mergeBase, files, scenarios, notes }. */
export function changes(root, baseRef) {
  const { head, mergeBases: bases } = mergeBases(root, baseRef);
  const mergeBase = bases[0];
  const notes = [];
  if (bases.length > 1) notes.push(`HEAD and the base have ${bases.length} merge bases; this listing uses the first.`);
  const baseFiles = treeFiles(root, mergeBase);
  const headFiles = treeFiles(root, head);
  const listOf = (commit, files, name) => {
    if (!files.has(LIST_FILE)) {
      notes.push(`${name} holds no \`${LIST_FILE}\`: for it, only the kinds that a path shows are counted.`);
      return () => false;
    }
    const { rows, problems } = parseList(blob(root, commit, LIST_FILE).toString('utf8'));
    if (problems.length) notes.push(`The list of ${name} has ${problems.length} problem${problems.length === 1 ? '' : 's'} (\`node tools/checks/trust.mjs --check\`); its readable rows are used.`);
    return matcher(rows.flatMap((r) => r.globs));
  };
  const inHead = listOf(head, headFiles, 'HEAD');
  const inBase = listOf(mergeBase, baseFiles, 'The merge base');
  const files = compareTrees(baseFiles, headFiles).filter((c) => inHead(c.file) || inBase(c.file) || derivedKind(c.file) !== null);
  return { head, mergeBase, files, scenarios: changedScenarios(root, mergeBase, head, baseFiles, headFiles), notes };
}

/** The listing as Markdown for a CI job summary; maxBytes cuts the table of scenarios. */
export function changedMarkdown(result, baseRef, { maxBytes = Infinity } = {}) {
  const { head, mergeBase, files, scenarios, notes } = result;
  const out = ['## Changes for the product owner\'s review (QA-8)', '', `HEAD ${code(head.slice(0, 12))} against ${code(mergeBase.slice(0, 12))}, its merge base with ${code(baseRef)}.`, ''];
  for (const n of notes) out.push(n, '');
  out.push(`### Trust-critical files: ${files.length} changed`, '');
  if (files.length === 0) out.push('None.', '');
  else out.push(...table(['File', 'Change'], files.map((f) => [code(f.file), f.change])), '');
  const count = (c) => scenarios.filter((s) => s.change === c).length;
  out.push(`### Scenarios: ${count('added')} added, ${count('changed')} changed, ${count('removed')} removed`, '');
  if (scenarios.length === 0) out.push('None.', '');
  else {
    const rows = scenarios.map((s) => [
      code(s.capability),
      code(s.name),
      s.change === 'changed' ? `changed: ${s.what.join(', ')}` : s.change,
      s.change === 'changed' && s.tagsBefore !== s.tags ? `${code(s.tags)}, before ${code(s.tagsBefore)}` : code(s.tags),
    ]);
    const [head, separator, ...lines] = table(['Capability', 'Scenario', 'Change', 'Tags'], rows);
    out.push(head, separator);
    let size = Buffer.byteLength(out.join('\n'));
    let shown = 0;
    for (const line of lines) {
      size += Buffer.byteLength(line) + 1;
      if (size > maxBytes) break;
      out.push(line);
      shown++;
    }
    out.push('');
    const left = lines.length - shown;
    if (left > 0) out.push(`… and ${left} more scenarios, left out for the size of a job summary: \`node tools/checks/trust.mjs --changed --base <ref>\` lists them all.`, '');
  }
  return `${out.join('\n')}`;
}

async function main(argv) {
  const args = parseArgs(argv, { flags: ['check', 'list', 'changed'], values: ['base', 'max-bytes'] });
  const modes = ['check', 'list', 'changed'].filter((m) => args[m]);
  if (modes.length !== 1) throw new UsageError('give exactly one of --check, --list and --changed');
  if (args.changed && !args.base) throw new UsageError('--changed needs --base <ref>: the base branch, for example origin/main');
  if (!args.changed && (args.base || args['max-bytes'])) throw new UsageError('--base and --max-bytes go with --changed');
  const maxBytes = args['max-bytes'] === undefined ? Infinity : Number(args['max-bytes']);
  if (!(maxBytes > 0)) throw new UsageError('--max-bytes takes a number of bytes');
  try {
    if (args.changed) {
      process.stdout.write(changedMarkdown(changes(args.root, args.base), args.base, { maxBytes }));
      return 0;
    }
    const { findings, rows, listed } = trustCheck(args.root);
    if (args.list) {
      for (const f of listed) console.log(f);
      return 0;
    }
    for (const f of findings) console.log(f);
    if (findings.length) {
      console.error(`trust: ${findings.length} finding${findings.length === 1 ? '' : 's'} in the list of trust-critical files (QA-8)`);
      return 1;
    }
    console.log(`trust: ${LIST_FILE} lists ${rows.reduce((a, r) => a + r.globs.length, 0)} globs, ${listed.length} files; every file of a kind that its path shows is listed`);
    return 0;
  } catch (e) {
    if (!(e instanceof GitError)) throw e;
    console.error(`trust: cannot run: ${e.message}`);
    return 2;
  }
}

run(main, import.meta.url);
