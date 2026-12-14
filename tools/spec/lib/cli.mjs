// What the commands of tools/spec share: arguments, the repository root, the list of spec files.

import { existsSync, readdirSync, realpathSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const DEFAULT_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');

export class UsageError extends Error {}

/**
 * Reads the arguments. spec: { flags: ['json'], values: ['platform'] }. `--root <dir>` is always
 * taken. Returns { root, positional, …named }.
 */
export function parseArgs(argv, spec = {}) {
  const flags = new Set(spec.flags ?? []);
  const values = new Set([...(spec.values ?? []), 'root']);
  const out = { root: DEFAULT_ROOT, positional: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) {
      out.positional.push(a);
      continue;
    }
    const name = a.slice(2);
    if (flags.has(name)) out[name] = true;
    else if (values.has(name)) {
      if (argv[i + 1] === undefined || argv[i + 1].startsWith('--')) throw new UsageError(`--${name} needs a value`);
      out[name] = argv[++i];
    } else throw new UsageError(`unknown option ${a}`);
  }
  out.root = path.resolve(out.root);
  if (!spec.positional && out.positional.length) throw new UsageError(`unexpected argument ${out.positional[0]}`);
  return out;
}

/** The capability spec files of a repository, sorted by capability: [{ capability, file }]. */
export function specFiles(root) {
  const dir = path.join(root, 'openspec', 'specs');
  if (!existsSync(dir)) return [];
  const out = [];
  for (const name of readdirSync(dir).sort()) {
    const sub = path.join(dir, name);
    if (!statSync(sub).isDirectory()) continue;
    const file = path.join(sub, 'spec.md');
    if (existsSync(file)) out.push({ capability: name, file });
    else out.push({ capability: name, file, missing: true });
  }
  return out;
}

/**
 * Runs a command's main function with the exit codes that every command of tools/spec uses, when
 * the module is the program that node was started with (and not imported by another command).
 */
export async function run(main, moduleUrl) {
  let started;
  try {
    started = pathToFileURL(realpathSync(process.argv[1])).href;
  } catch {
    started = null;
  }
  if (moduleUrl !== started) return;
  try {
    const code = await main(process.argv.slice(2));
    process.exitCode = code ?? 0;
  } catch (e) {
    if (e instanceof UsageError) {
      console.error(`usage error: ${e.message}`);
    } else if (e && e.problems) {
      console.error(e.message);
    } else {
      console.error(e && e.stack ? e.stack : String(e));
    }
    process.exitCode = 2;
  }
}
