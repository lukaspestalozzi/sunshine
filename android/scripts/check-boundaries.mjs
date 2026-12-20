#!/usr/bin/env node
// The boundary check of the Android app (design D3, D5.6). Trust-critical (QA-8).
//
// Reads every Kotlin file of the app (android/core/src/main/, android/applib/src/main/) and of the
// tests (android/*/src/test/, android/*/src/androidTest/, and android/harness/src/main/, which is
// test code), and fails, naming file, line and rule, on:
//
// - an import across the layers of D3 in the wrong direction. The layers, from the bottom:
//   core, testhook, platform, data, engine, state, ui, work, app. A file imports only from its own
//   layer and from those below it; besides, ui and work may name the composition root
//   (sunshine.app.AppGraph and sunshine.app.SunshineApplication), from which the activity and the
//   download worker take the app's services. (testhook is below platform because Platform holds
//   the TestHook; testhook imports nothing of platform.) No file of the app imports the harness.
// - in core: any import of android.*, androidx.* or java.io.File;
// - outside platform/ (core included): the doors of D5.6 to time, timers, threads, the network,
//   storage, positions, background work (androidx.work also in work/), other apps, randomness and
//   the device's locale;
// - anywhere in the app: a Kotlin object or companion with a var, a var or lateinit var at the
//   top level (an extension property aside), ViewModel, SnackbarHost, rememberInfiniteTransition;
// - in the tests: @Ignore, assumeTrue, assumeFalse, Assume., a retry rule, @FlakyTest (QA-3).
// - in the harness (android/harness/src/main/) outside side/local/, stub/ and app/: a name that
//   reaches into the app's process (change emulator-driver, S2-D6): Compose's test API, Compose's
//   SemanticsNode, the app's graph and application, the harness's application and platform,
//   ApplicationProvider and side/local/ itself. The runner, the steps and the world read the app
//   only through side/'s interfaces, so that the driver can run them outside the app's process.
//   side/local/ is the app's side in the app's own process, stub/ the self-test's app, app/ the
//   harness's application and platform, which run in the app's process.
//
// Comments and the text of strings are not read; the code inside a string's ${...} is.
// There is no way to accept a finding.
//
// Usage: node android/scripts/check-boundaries.mjs [--android <dir>]
// Exit codes: 0 no finding; 1 findings; 2 the check could not run.

import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const LAYERS = ['core', 'testhook', 'platform', 'data', 'engine', 'state', 'ui', 'work', 'app'];
const APP_DIRS = new Set(LAYERS.filter((l) => l !== 'core' && l !== 'app'));
const COMPOSITION_ROOT = new Set(['sunshine.app.AppGraph', 'sunshine.app.SunshineApplication']);

/**
 * The doors that only platform/ opens (D5.6). Each rule: an id, a regular expression on code
 * without comments and strings, and where else it is allowed.
 */
export const PLATFORM_ONLY = [
  ['System.currentTimeMillis', /\bSystem\s*\.\s*currentTimeMillis\b/],
  ['System.nanoTime', /\bSystem\s*\.\s*nanoTime\b/],
  ['SystemClock', /\bSystemClock\b/],
  ['Instant.now', /\bInstant\s*\.\s*now\b/],
  ['LocalDate.now', /\bLocalDate\s*\.\s*now\b/],
  ['LocalDateTime.now', /\bLocalDateTime\s*\.\s*now\b/],
  ['LocalTime.now', /\bLocalTime\s*\.\s*now\b/],
  ['ZonedDateTime.now', /\bZonedDateTime\s*\.\s*now\b/],
  ['OffsetDateTime.now', /\bOffsetDateTime\s*\.\s*now\b/],
  ['OffsetTime.now', /\bOffsetTime\s*\.\s*now\b/],
  ['Year.now', /\bYear\s*\.\s*now\b/],
  ['YearMonth.now', /\bYearMonth\s*\.\s*now\b/],
  ['MonthDay.now', /\bMonthDay\s*\.\s*now\b/],
  ['java.time.Clock', /\bjava\.time\.Clock\b|\bClock\s*\.\s*system(?:UTC|DefaultZone)\b/],
  ['ZoneId.systemDefault', /\bZoneId\s*\.\s*systemDefault\b/],
  ['TimeZone.getDefault', /\bTimeZone\s*\.\s*getDefault\b/],
  ['Thread(', /\bThread\s*[({]|\bkotlin\.concurrent\.(?:thread|timer|fixedRateTimer|\*)/],
  ['Thread.sleep', /\bThread\s*\.\s*sleep\b/],
  ['Executors', /\b(?:Executors|(?:Scheduled)?ThreadPoolExecutor|ForkJoinPool)\b/],
  ['Handler(', /\bHandler(?:Thread)?\s*\(/],
  ['postDelayed', /\b(?:postDelayed|postAtTime|sendMessageDelayed|sendEmptyMessageDelayed)\b/],
  ['Timer(', /\b(?:CountDown)?Timer\s*\(/],
  ['kotlinx.coroutines.delay', /\bkotlinx\.coroutines\.(?:delay\b|\*)/],
  ['withTimeout', /\bwithTimeout(?:OrNull)?\b/],
  ['Dispatchers.', /\bDispatchers\s*\./],
  ['GlobalScope', /\bGlobalScope\b/],
  ['okhttp3.', /\bokhttp3\./],
  ['java.net.', /\bjava\.net\./],
  ['android.location.', /\bandroid\.location\./],
  ['android.net.', /\bandroid\.net\./],
  ['androidx.work.', /\bandroidx\.work\./, 'work'],
  ['getSharedPreferences', /\bgetSharedPreferences\b/],
  ['openOrCreateDatabase', /\bopenOrCreateDatabase\b/],
  ['filesDir', /\b(?:filesDir|getFilesDir|getExternalFilesDirs?|externalFilesDirs?)\b/],
  ['cacheDir', /\b(?:cacheDir|getCacheDir|externalCacheDirs?|getExternalCacheDirs?)\b/],
  ['noBackupFilesDir', /\b(?:noBackupFilesDir|getNoBackupFilesDir)\b/],
  ['startActivity', /\bstartActivit(?:y|ies)\w*/],
  ['Math.random', /\bMath\s*\.\s*random\b/],
  ['Random(', /\bRandom\s*(?:\(|\.\s*(?:next\w*|Default)\b)/],
  ['Locale.getDefault', /\bLocale\s*\.\s*getDefault\b/],
  // String.format(...) and the Kotlin "...".format(...) take the device's locale unless given one.
  ['String.format( without a locale', /(?:\bString\s*\.\s*format|"\s*\.\s*format)\s*\(\s*(?!(?:java\.util\.)?Locale\b)/],
].map(([id, re, alsoIn]) => ({ id, re, alsoIn: alsoIn ?? null }));

/** What the app never holds anywhere (D3's first rule, D4.11). */
export const NOWHERE_IN_APP = [
  ['ViewModel', /\bViewModel\b/],
  ['SnackbarHost', /\bSnackbarHost\w*/],
  ['rememberInfiniteTransition', /\brememberInfiniteTransition\b/],
].map(([id, re]) => ({ id, re }));

/** What no test holds (QA-3). */
export const NOWHERE_IN_TESTS = [
  ['@Ignore', /@(?:[\w.]+\.)?(?:Ignore|Disabled)\b/],
  ['assumeTrue', /\bassumeTrue\b/],
  ['assumeFalse', /\bassumeFalse\b/],
  ['Assume.', /\bAssum(?:e|ptions)\b/],
  ['@FlakyTest', /@(?:[\w.]+\.)?FlakyTest\b/],
].map(([id, re]) => ({ id, re }));

/**
 * What the harness outside side/local/, stub/ and app/ never names (change emulator-driver,
 * S2-D6): each reaches into the app's process.
 */
export const APP_SIDE_ONLY = [
  ['compose-test', /\bandroidx\.compose\.ui\.test\b/],
  ['SemanticsNode', /\bandroidx\.compose\.ui\.semantics\.(?:SemanticsNode\b|\*)/],
  ['AppGraph', /\bsunshine\.app\.(?:AppGraph\b|SunshineApplication\b|\*)/],
  ['HarnessApplication', /\bsunshine\.harness\.app\.(?:HarnessApplication\b|HarnessPlatform\b|\*)/],
  ['ApplicationProvider', /\bandroidx\.test\.core\.app\.(?:ApplicationProvider\b|\*)/],
  ['side/local', /\bsunshine\.harness\.side\.local\b/],
].map(([id, re]) => ({ id, re }));

/** True for a file of the harness that may reach into the app's process (APP_SIDE_ONLY). */
export function appSide(rel) {
  return /^harness\/src\/main\/(?:kotlin|java)\/sunshine\/harness\/(?:side\/local|stub|app)\//.test(rel);
}

/**
 * The code of a Kotlin file with comments and the text of strings and characters replaced by
 * spaces; line breaks are kept, so that line numbers stay. The code of string templates stays.
 */
export function codeOnly(text) {
  const out = text.split('');
  const blank = (i) => {
    if (out[i] !== '\n') out[i] = ' ';
  };
  let i = 0;
  // A stack of contexts: 'code' (with the depth of braces of a template), 'string', 'raw'.
  const stack = [{ kind: 'code', braces: 0 }];
  while (i < text.length) {
    const top = stack[stack.length - 1];
    const c = text[i];
    const next = text[i + 1];
    if (top.kind === 'code') {
      if (c === '/' && next === '/') {
        while (i < text.length && text[i] !== '\n') blank(i++);
        continue;
      }
      if (c === '/' && next === '*') {
        let depth = 0;
        while (i < text.length) {
          if (text[i] === '/' && text[i + 1] === '*') {
            depth++;
            blank(i++);
            blank(i++);
          } else if (text[i] === '*' && text[i + 1] === '/') {
            depth--;
            blank(i++);
            blank(i++);
            if (depth === 0) break;
          } else blank(i++);
        }
        continue;
      }
      if (c === '"' && next === '"' && text[i + 2] === '"') {
        stack.push({ kind: 'raw' });
        i += 3;
        continue;
      }
      if (c === '"') {
        stack.push({ kind: 'string' });
        i++;
        continue;
      }
      if (c === "'") {
        // A character literal: 'a', '\n', 'A'.
        let j = i + 1;
        if (text[j] === '\\') j += text[j + 1] === 'u' ? 6 : 2;
        else j += 1;
        if (text[j] === "'") {
          for (let k = i + 1; k < j; k++) blank(k);
          i = j + 1;
          continue;
        }
        i++;
        continue;
      }
      if (c === '{') top.braces++;
      if (c === '}') {
        if (top.braces === 0 && stack.length > 1) {
          // The end of a template's code: back into the string.
          stack.pop();
          i++;
          continue;
        }
        top.braces--;
      }
      i++;
      continue;
    }
    // Inside a string.
    if (top.kind === 'string' && c === '\\') {
      blank(i++);
      blank(i++);
      continue;
    }
    if (top.kind === 'string' && c === '"') {
      stack.pop();
      i++;
      continue;
    }
    if (top.kind === 'raw' && c === '"' && next === '"' && text[i + 2] === '"') {
      while (text[i] === '"' && text[i + 3] === '"') i++; // """" ends with the last three quotes
      stack.pop();
      i += 3;
      continue;
    }
    if (c === '$' && next === '{') {
      stack.push({ kind: 'code', braces: 0 });
      i += 2;
      continue;
    }
    blank(i++);
  }
  return out.join('');
}

/** The layer of a file of the app, from its path under android/, or null for a file of no layer. */
export function layerOf(rel) {
  if (rel.startsWith('core/src/main/')) return 'core';
  const m = rel.match(/^applib\/src\/main\/(?:kotlin|java)\/sunshine\/app\/(.+)$/);
  if (!m) return null;
  const first = m[1].split('/')[0];
  return m[1].includes('/') && APP_DIRS.has(first) ? first : 'app';
}

/**
 * The layer that an imported name belongs to, or null for a name outside the app. The classes that
 * Android generates are of no layer: `sunshine.app.R`, the app's resources (a layer that draws or
 * notifies names its resources: ui/look its bundled fonts, LOOK-2), and `sunshine.app.BuildConfig`,
 * what the build declares (data's User-Agent names :app's version, NETW-2).
 */
export function layerOfImport(name) {
  if (name.startsWith('sunshine.core.') || name === 'sunshine.core') return 'core';
  if (name === 'sunshine.app.R' || name.startsWith('sunshine.app.R.')) return null;
  if (name === 'sunshine.app.BuildConfig') return null;
  const m = name.match(/^sunshine\.app\.(\w+)/);
  if (!m) return null;
  return APP_DIRS.has(m[1]) ? m[1] : 'app';
}

/** The kind of a Kotlin file under android/: 'app', 'test' or null. */
export function kindOf(rel) {
  if (/^(?:core|applib)\/src\/main\/.*\.kt$/.test(rel)) return 'app';
  if (/^harness\/src\/main\/.*\.kt$/.test(rel)) return 'test';
  if (/^[^/]+\/src\/(?:test|androidTest)\/.*\.kt$/.test(rel)) return 'test';
  // The emulator's parts that both runners compile, the agent and the driver (change emulator-driver, 3b.2).
  if (/^app\/src\/emulatorShared\/.*\.kt$/.test(rel)) return 'test';
  if (/^(?:agent|driver)\/src\/main\/.*\.kt$/.test(rel)) return 'test';
  return null;
}

/** The findings of one file: [{ line, rule, message }]. */
export function checkFile(rel, text) {
  const kind = kindOf(rel);
  if (kind === null) return [];
  const code = codeOnly(text);
  const lines = code.split('\n');
  const findings = [];
  const add = (index, rule, message) => findings.push({ line: index + 1, rule, message });

  if (kind === 'test') {
    lines.forEach((line, n) => {
      for (const r of NOWHERE_IN_TESTS) if (r.re.test(line)) add(n, r.id, `${r.id} in a test: every test runs as written (QA-3)`);
    });
    retryRules(lines).forEach((n) => add(n, 'retry rule', 'a retry rule in a test: no test is retried (QA-3)'));
    if (/^harness\/src\/main\//.test(rel) && !appSide(rel)) {
      lines.forEach((line, n) => {
        for (const r of APP_SIDE_ONLY) {
          if (r.re.test(line)) add(n, r.id, `${r.id} outside side/local/, stub/ and app/: the harness reads the app through side/ (emulator-driver S2-D6)`);
        }
      });
    }
    return findings.sort((a, b) => a.line - b.line);
  }

  const layer = layerOf(rel);
  lines.forEach((line, n) => {
    const imp = line.match(/^\s*import\s+([\w.]+(?:\.\*)?)/);
    if (imp) {
      const name = imp[1];
      if (layer === 'core' && /^(?:android|androidx)\./.test(name)) add(n, 'core-android', `core imports ${name}: core cannot name Android (D3)`);
      if (layer === 'core' && /^java\.io\.File\b/.test(name)) add(n, 'core-file', `core imports ${name}: core does no I/O (D3)`);
      if (/^sunshine\.harness\b/.test(name)) add(n, 'harness-in-app', `the app imports ${name}: the APK holds no code of the harness (D5.1)`);
      const target = layerOfImport(name);
      if (layer !== null && target !== null) {
        const allowed =
          LAYERS.indexOf(target) <= LAYERS.indexOf(layer) ||
          ((layer === 'ui' || layer === 'work') && COMPOSITION_ROOT.has(name));
        if (!allowed) add(n, 'layer', `${layer} imports ${name} of the layer ${target}, above it (D3)`);
      }
    }
    if (layer !== 'platform') {
      for (const r of PLATFORM_ONLY) {
        if (r.alsoIn !== null && r.alsoIn === layer) continue;
        if (r.re.test(line)) add(n, r.id, `${r.id} outside platform/${r.alsoIn ? ` and ${r.alsoIn}/` : ''}: it goes through Platform (D5.6)`);
      }
    }
    for (const r of NOWHERE_IN_APP) if (r.re.test(line)) add(n, r.id, `${r.id} in the app (D3, D4.11)`);
  });
  for (const f of stateOutsideTheGraph(lines)) add(f.line, f.rule, f.message);
  return findings.sort((a, b) => a.line - b.line);
}

/** Lines with a JUnit rule whose declaration names a retry or a repeat. */
function retryRules(lines) {
  const found = [];
  lines.forEach((line, n) => {
    if (!/@(?:get:)?Rule\b/.test(line)) return;
    const declaration = lines.slice(n, n + 3).join(' ');
    if (/retry|repeat|rerun/i.test(declaration)) found.push(n);
  });
  return found;
}

/**
 * A var in an object or companion object, and a var or lateinit var at the top level that is no
 * extension property: state that would outlive the graph (D3's first rule). Reads code without
 * comments and strings (codeOnly), line by line, and follows the depth of braces. An object
 * expression (`object : Runnable { ... }`, `= object { ... }`) is an instance, not a singleton.
 */
function stateOutsideTheGraph(lines) {
  const findings = [];
  const MODIFIERS = String.raw`(?:(?:private|internal|public|protected|override|open|final|const|lateinit|actual|expect|@[\w.:]+(?:\([^)]*\))?)\s+)*`;
  const VAR = new RegExp(String.raw`^\s*${MODIFIERS}var\s+(?:<[^>]*>\s*)?([\w.<>, ?*]+?)\s*(?::|=|\bby\b|$)`);
  const LATEINIT = new RegExp(String.raw`^\s*${MODIFIERS.replace('lateinit|', '')}lateinit\s+(?:${MODIFIERS})var\b`);
  // A named object or a companion: `object Keys {`, `private data object Idle`, `companion object {`.
  const OBJECT = /^\s*(?:(?:private|internal|public|protected|data|actual|expect|@[\w.:]+(?:\([^)]*\))?)\s+)*(?:companion\s+object\b|object\s+\w)/;
  const DECLARATION = /^\s*(?:(?:private|internal|public|protected|data|enum|sealed|abstract|open|inner|value|annotation|fun|companion|override|const|lateinit|actual|expect|@[\w.:]+(?:\([^)]*\))?)\s+)*(?:class|interface|fun|val|var|object|typealias|import|package)\b/;
  let depth = 0;
  const objectDepths = []; // the depths of the bodies of the objects that are open
  let pendingObject = false; // a named object's header seen, its body's brace not yet
  lines.forEach((line, n) => {
    const startDepth = depth;
    const insideObject = objectDepths.length > 0 && objectDepths[objectDepths.length - 1] === startDepth;
    if (pendingObject && DECLARATION.test(line)) pendingObject = false; // the object had no body
    const declaration = line.match(VAR);
    const lateinit = LATEINIT.test(line);
    if (declaration) {
      const receiver = /^[\w<>, ?*]+\./.test(declaration[1]);
      if (insideObject) findings.push({ line: n, rule: 'object var', message: 'a var in an object or companion: nothing of the app lives outside AppGraph (D3)' });
      else if (startDepth === 0 && lateinit) findings.push({ line: n, rule: 'top-level lateinit var', message: 'a lateinit var at the top level: nothing of the app lives outside AppGraph (D3)' });
      else if (startDepth === 0 && !receiver) findings.push({ line: n, rule: 'top-level var', message: 'a var at the top level: nothing of the app lives outside AppGraph (D3)' });
    }
    if (OBJECT.test(line)) {
      pendingObject = true;
      // `object Keys { var last = 0 }` on one line.
      if (/\{[^}]*(?:^|[\s;{])var\s/.test(line)) findings.push({ line: n, rule: 'object var', message: 'a var in an object or companion: nothing of the app lives outside AppGraph (D3)' });
    }
    for (const ch of line) {
      if (ch === '{') {
        depth++;
        if (pendingObject) {
          objectDepths.push(depth);
          pendingObject = false;
        }
      } else if (ch === '}') {
        if (objectDepths.length > 0 && objectDepths[objectDepths.length - 1] === depth) objectDepths.pop();
        depth--;
      }
    }
  });
  return findings;
}

/** Every Kotlin file under the android folder that the check reads, relative to it. */
export function kotlinFiles(android) {
  const files = [];
  const walk = (dir, rel) => {
    for (const name of readdirSync(dir).sort()) {
      if (name === 'build' || name === '.gradle' || name === '.kotlin' || name === 'scripts') continue;
      const full = path.join(dir, name);
      const r = rel ? `${rel}/${name}` : name;
      if (statSync(full).isDirectory()) walk(full, r);
      else if (name.endsWith('.kt') && kindOf(r) !== null) files.push(r);
    }
  };
  walk(android, '');
  return files;
}

export function checkTree(android) {
  const findings = [];
  const files = kotlinFiles(android);
  for (const rel of files) {
    for (const f of checkFile(rel, readFileSync(path.join(android, rel), 'utf8'))) findings.push({ file: rel, ...f });
  }
  return { files, findings };
}

function main(argv) {
  let android = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--android' && argv[i + 1]) android = path.resolve(argv[++i]);
    else {
      console.error(`usage error: unknown option ${argv[i]}\nusage: node android/scripts/check-boundaries.mjs [--android <dir>]`);
      return 2;
    }
  }
  let result;
  try {
    result = checkTree(android);
  } catch (e) {
    console.error(`the boundary check could not run: ${e.message}`);
    return 2;
  }
  for (const f of result.findings) console.log(`android/${f.file}:${f.line}: [${f.rule}] ${f.message}`);
  if (result.findings.length > 0) {
    console.log(`\n${result.findings.length} finding(s) in ${new Set(result.findings.map((f) => f.file)).size} of ${result.files.length} Kotlin files (design D3, D5.6).`);
    return 1;
  }
  console.log(`The boundaries hold: ${result.files.length} Kotlin files, no finding (design D3, D5.6).`);
  return 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = main(process.argv.slice(2));
}
