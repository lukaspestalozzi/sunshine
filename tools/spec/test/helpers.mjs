// Helpers of the tests of tools/spec: the real repository, and small repositories in a temporary
// folder that hold the real STEPS.md beside fixture specs.

import { cpSync, mkdirSync, mkdtempSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const HERE = path.dirname(fileURLToPath(import.meta.url));
export const TOOLS = path.resolve(HERE, '..');
export const REPO = path.resolve(HERE, '..', '..', '..');
export const VALID = readFileSync(path.join(HERE, 'fixtures', 'valid', 'openspec', 'specs', 'fixture', 'spec.md'), 'utf8');
export const STEPS = readFileSync(path.join(REPO, 'openspec', 'STEPS.md'), 'utf8');

/**
 * A repository in a temporary folder. specs: { capability: text }. spec and cases default to the
 * real ones (linked); `spec` replaces SPEC.md and `cases` ({ name: rules[] }) replaces the cases.
 */
export function makeRoot({ specs = {}, spec = null, cases = null, steps = null } = {}) {
  const root = mkdtempSync(path.join(os.tmpdir(), 'spectools-'));
  mkdirSync(path.join(root, 'openspec', 'specs'), { recursive: true });
  writeFileSync(path.join(root, 'openspec', 'STEPS.md'), steps ?? STEPS);
  if (spec === null && cases === null) {
    symlinkSync(path.join(REPO, 'spec'), path.join(root, 'spec'));
  } else {
    mkdirSync(path.join(root, 'spec', 'testdata'), { recursive: true });
    cpSync(path.join(REPO, 'spec', 'testdata', 'SETS.md'), path.join(root, 'spec', 'testdata', 'SETS.md'));
    writeFileSync(path.join(root, 'spec', 'SPEC.md'), spec ?? readFileSync(path.join(REPO, 'spec', 'SPEC.md'), 'utf8'));
    for (const [name, rules] of Object.entries(cases ?? {})) {
      const [dir, folder] = name.includes('/') ? name.split('/') : ['cases', name];
      mkdirSync(path.join(root, 'spec', dir, folder), { recursive: true });
      writeFileSync(path.join(root, 'spec', dir, folder, 'case.toml'), `ref = ""\ndescription = "A case of the tests"\nrules = [${rules.map((r) => `"${r}"`).join(', ')}]\nkind = "sun-position"\ndem = []\n`);
    }
  }
  for (const [capability, text] of Object.entries(specs)) {
    mkdirSync(path.join(root, 'openspec', 'specs', capability), { recursive: true });
    if (text === null) continue; // a capability folder without spec.md
    writeFileSync(path.join(root, 'openspec', 'specs', capability, 'spec.md'), text);
  }
  return root;
}

/** Runs a command of tools/spec. Returns { status, stdout, stderr }. */
export function runTool(name, args) {
  const r = spawnSync(process.execPath, [path.join(TOOLS, name), ...args], { encoding: 'utf8' });
  return { status: r.status, stdout: r.stdout, stderr: r.stderr };
}

/** Replaces the one occurrence of `from` in `text`; throws when it is not there exactly once. */
export function replaceOnce(text, from, to) {
  const first = text.indexOf(from);
  if (first < 0) throw new Error(`fixture: text not found: ${from}`);
  if (text.indexOf(from, first + 1) >= 0) throw new Error(`fixture: text found twice: ${from}`);
  return text.slice(0, first) + to + text.slice(first + from.length);
}
