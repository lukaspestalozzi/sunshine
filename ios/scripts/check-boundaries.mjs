#!/usr/bin/env node
// The boundary check of the iPhone app (design D3, D6.5): which module may import which, and the
// names that a module never uses, because the platform enters through the seam alone and nothing of
// the app outlives its AppGraph. Trust-critical (QA-8).
//
//   node ios/scripts/check-boundaries.mjs [--root <repository>]
//
// It reads the Swift files of ios/Sources/, ios/Apple/, ios/App/ and ios/Hands/ and both package
// manifests, line by line, without their comments and the text of their string literals (code in
// an interpolation is read). Unit tests under ios/Tests/ are not bound by it. It sees names, not
// types: a name that is forbidden is forbidden also where it would mean something else, and the
// code takes another name. The tables below are the design's; ios/scripts/check-boundaries.test.mjs
// shows each rule failing.
//
// Exit codes: 0 fine, 1 findings, one per line as <file>:<line>: <rule>: <what>, 2 the check could
// not run.

import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { parseArgs, run, UsageError } from '../../tools/spec/lib/cli.mjs';

// --- the import table of D3 ------------------------------------------------------------------

const [CORE, PLATFORM, DATA, ENGINE, STATE, PRESENTATION, APP] = ['Core', 'Platform', 'Data', 'Engine', 'State', 'Presentation', 'App'].map((n) => `Sunshine${n}`);
const [UI, APPLE, AGENT, AGENT_APPLE, HARNESS] = ['UI', 'Apple', 'Agent', 'AgentApple', 'Harness'].map((n) => `Sunshine${n}`);

/**
 * What each module may import. Foundation is allowed in every portable module, for `Data`, math
 * and `JSONSerialization` (packages/00-common.md); the forbidden names below keep the rest of it
 * out. A module without a row fails.
 */
export const IMPORTS = {
  [CORE]: ['CWebPDecoder', 'Foundation'],
  [PLATFORM]: [CORE, 'CSQLite', 'Foundation', 'Synchronization'],
  [DATA]: [CORE, PLATFORM, 'Foundation'],
  [ENGINE]: [CORE, PLATFORM, DATA, 'Foundation'],
  [STATE]: [CORE, PLATFORM, DATA, ENGINE, 'Foundation', 'Observation'],
  [PRESENTATION]: [CORE, PLATFORM, STATE, 'Foundation', 'Observation'],
  [APP]: [CORE, PLATFORM, DATA, ENGINE, STATE, PRESENTATION, 'Foundation', 'Observation'],
  [UI]: [CORE, PRESENTATION, 'SwiftUI', 'UIKit', 'QuartzCore'],
  [APPLE]: [CORE, PLATFORM, APP, 'Foundation', 'Synchronization', 'UIKit', 'CoreLocation', 'Network', 'BackgroundTasks'],
  [AGENT]: [CORE, PLATFORM, DATA, ENGINE, STATE, PRESENTATION, APP, 'Foundation', 'Synchronization'],
  // Core and Platform for the types of the seam that its location wrapper implements.
  [AGENT_APPLE]: [CORE, PLATFORM, AGENT, APPLE, UI, 'Foundation', 'Synchronization', 'UIKit'],
  [HARNESS]: [CORE, PLATFORM, AGENT, 'CWebPEncoder', 'Foundation', 'Synchronization'],
  'sunshine-test': [HARNESS, 'Foundation'],
};
/** The model device builds the app in the driver's process (D6.4). */
const MODEL_IMPORTS = [...IMPORTS[HARNESS], APP, STATE, PRESENTATION];
/** A step knows the world and the device, and of the app only Core's value types. */
const STEP_IMPORTS = [CORE, AGENT, 'Foundation'];
/** The C targets hold no Swift. */
const C_TARGETS = ['CWebPDecoder', 'CWebPEncoder', 'CSQLite'];

// --- the forbidden names ---------------------------------------------------------------------

const BEHIND_THE_SEAM = [CORE, DATA, ENGINE, STATE, PRESENTATION, APP];
const APP_MODULES = [...BEHIND_THE_SEAM, PLATFORM, UI];
const word = (...names) => new RegExp(`(?<!\\w)(?:${names.join('|')})(?!\\w)`);
const inFile = (...names) => (file) => names.some((n) => file.endsWith(`/${n}`));

/**
 * The names, each with the modules it is forbidden in, or `where`, a function of the file's place.
 * `except` names the files that a rule leaves out.
 */
export const NAMES = [
  { rule: 'time', in: BEHIND_THE_SEAM, pattern: word('Date', 'ContinuousClock', 'SuspendingClock', 'CFAbsoluteTimeGetCurrent', 'clock_gettime', 'gettimeofday', 'mach_absolute_time'), why: 'the time comes from Platform.clock' },
  { rule: 'time zone', in: BEHIND_THE_SEAM, pattern: word('TimeZone', 'NSTimeZone', 'Calendar', 'DateComponents'), why: 'the zone comes from Platform.clock and days from Core' },
  { rule: 'locale', in: BEHIND_THE_SEAM, pattern: word('Locale'), why: 'the app writes every text the same in every locale' },
  { rule: 'formatter', in: BEHIND_THE_SEAM, pattern: /(?<!\w)\w*Formatter(?!\w)|(?<!\w)FormatStyle(?!\w)|\.formatted\s*\(|String\s*\(\s*(?:format|localized)\s*:/, why: 'numbers and times are written by Core' },
  { rule: 'files', in: BEHIND_THE_SEAM, pattern: word('FileManager', 'FileHandle'), why: 'files are kept through Platform.storage' },
  { rule: 'settings store', in: BEHIND_THE_SEAM, pattern: word('UserDefaults'), why: 'settings are kept through Platform.storage' },
  { rule: 'network', in: BEHIND_THE_SEAM, pattern: word('URLSession', 'URLRequest'), why: 'requests go through Platform.http' },
  { rule: 'process', in: BEHIND_THE_SEAM, pattern: word('ProcessInfo'), why: 'the platform is read through the seam' },
  { rule: 'threads', in: BEHIND_THE_SEAM, pattern: /(?<!\w)(?:Dispatch\w*|Thread|OperationQueue|pthread_\w+)(?!\w)|(?<![\w.])u?sleep\s*\(/, why: 'slow work goes through Platform.tasks' },
  { rule: 'timer', in: BEHIND_THE_SEAM, pattern: word('Timer', 'RunLoop'), why: 'every timer is an entry of Platform.clock' },
  { rule: 'random', in: BEHIND_THE_SEAM, pattern: /(?<!\w)SystemRandomNumberGenerator(?!\w)|\.random\s*\(|\.randomElement\s*\(|\.shuffled?\s*\(\s*\)|(?<![\w.])arc4random\w*|(?<![\w.])UUID\s*\(\s*\)/, why: 'the app does nothing at random' },
  { rule: 'concurrency', in: [...BEHIND_THE_SEAM, UI], pattern: /(?<!\w)(?:Task|TaskGroup)(?!\w)|(?<![\w.])(?:async|await)(?!\w)|(?<![\w.])actor\s+[A-Z]/, why: 'the app has the main actor and Platform.tasks, whose work can be counted (D5.3)' },
  { rule: 'sqlite', where: (f) => f.module !== PLATFORM, pattern: /(?<!\w)(?:sqlite3_\w+|CSQLite)(?!\w)/, why: 'SQLite is used through SQLiteDatabase' },
  { rule: 'print', in: APP_MODULES, pattern: /(?<![\w.])(?:print|debugPrint|NSLog)\s*\(/, why: 'the app writes no log' },
  { rule: 'singleton', in: [...BEHIND_THE_SEAM, UI], pattern: /(?<!\w)[A-Z]\w*\.(?:shared|standard|default|current)(?!\w)/, why: 'everything of the app lives in AppGraph (D6.5)' },

  // Every file: rules of the product and of the test build.
  { rule: 'heading', where: () => true, pattern: /startUpdatingHeading/, why: 'the app never asks for the heading (POS-4)' },
  { rule: 'notifications', where: () => true, pattern: /(?<!\w)UN(?:User|Mutable|Notification|Authorization)\w*/, why: 'the app sends no notification (step 182)' },
  { rule: 'test build', where: (f) => (['Apple', 'App'].includes(f.area) || APP_MODULES.includes(f.module)) && f.module !== AGENT_APPLE && f.path !== 'ios/App/main.swift', pattern: /(?<!\w)(?:HARNESS|SunshineAgent\w*|SunshineHarness\w*)(?!\w)/, why: 'only App/main.swift and SunshineAgentApple know the test build (D3)' },
  { rule: 'unchecked', where: (f) => f.module !== PLATFORM, pattern: /@unchecked\s+Sendable/, why: 'only SunshinePlatform guards state by hand; elsewhere Guarded, Mutex or the main actor' },

  // The views (packages/00-common.md, "The SwiftUI and UIKit subset").
  { rule: 'platform in a view', in: [UI], pattern: /(?<!\w)(?:URLSession|CLLocationManager|UserDefaults|FileManager|Timer|DispatchQueue)(?!\w)|@(?:AppStorage|SceneStorage)(?!\w)/, why: 'a view draws its model; the platform is behind the seam' },
  { rule: 'motion', in: [UI], except: inFile('Look/Motion.swift'), pattern: /(?<!\w)withAnimation(?!\w)|\.animation\s*\(/, why: 'only Look/Motion.swift animates, on the app\'s clock (D5.2)' },
  { rule: 'gesture recogniser', in: [UI], except: inFile('Look/Pages.swift'), pattern: /(?<!\w)UI\w*GestureRecognizer(?!\w)/, why: 'touches go to the app\'s own gestures (D5.5); only Look/Pages.swift has the edge swipe' },
  { rule: 'SwiftUI gesture', in: [UI], pattern: /\.(?:gesture|simultaneousGesture|highPriorityGesture|onTapGesture|onLongPressGesture)(?!\w)/, why: 'SwiftUI times its gestures itself (D5.5)' },
  { rule: 'SwiftUI container', in: [UI], pattern: /(?<![\w.])(?:NavigationStack|NavigationView|NavigationSplitView|TabView|List|Form)\s*[({]|\.(?:sheet|fullScreenCover|popover|alert|confirmationDialog|task)\s*[({]/, why: 'pages and sheets are the app\'s own (D4.7)' },
  { rule: 'window size', in: [UI], except: inFile('Look/WindowReader.swift'), pattern: word('GeometryReader'), why: 'only Look/WindowReader.swift reads the window' },
];

// --- reading Swift ---------------------------------------------------------------------------

/**
 * The code of a Swift text: the same lines and columns, with every comment and the text of every
 * string literal replaced by spaces. The quotes stay, and so does the code of an interpolation.
 */
export function codeOf(text) {
  const out = text.split('');
  const blank = (from, to) => {
    for (let k = from; k < to && k < out.length; k++) if (out[k] !== '\n') out[k] = ' ';
  };
  let i = 0;
  const comment = () => {
    const start = i;
    if (text.startsWith('//', i)) {
      while (i < text.length && text[i] !== '\n') i++;
    } else {
      let depth = 0;
      do {
        if (text.startsWith('/*', i)) {
          depth++;
          i += 2;
        } else if (text.startsWith('*/', i)) {
          depth--;
          i += 2;
        } else i++;
      } while (depth > 0 && i < text.length);
    }
    blank(start, i);
  };
  const string = () => {
    let hashes = 0;
    while (text[i + hashes] === '#') hashes++;
    i += hashes;
    const quote = text.startsWith('"""', i) ? '"""' : '"';
    i += quote.length;
    const end = quote + '#'.repeat(hashes);
    const escape = `\\${'#'.repeat(hashes)}`;
    while (i < text.length && !text.startsWith(end, i)) {
      if (text.startsWith(`${escape}(`, i)) {
        blank(i, i + escape.length);
        i += escape.length + 1;
        code(')');
      } else if (text.startsWith(escape, i)) {
        blank(i, i + escape.length + 1);
        i += escape.length + 1;
      } else if (text[i] === '\n' && quote === '"') return; // an unfinished literal ends with its line
      else {
        blank(i, i + 1);
        i++;
      }
    }
    i += end.length;
  };
  /** Reads code up to the closing bracket that ends an interpolation, or to the end. */
  function code(until) {
    let depth = 0;
    while (i < text.length) {
      if (text.startsWith('//', i) || text.startsWith('/*', i)) comment();
      else if (text[i] === '"' || (text[i] === '#' && /^#+"/.test(text.slice(i, i + 8)))) string();
      else {
        if (until && text[i] === '(') depth++;
        if (until && text[i] === until && depth-- === 0) {
          i++;
          return;
        }
        i++;
      }
    }
  }
  code(null);
  return out.join('');
}

const IMPORT = /(?:^|;)\s*(?:@\w+(?:\([^)]*\))?\s+)*(?:(?:public|package|internal|fileprivate|private)\s+)?import\s+(?:(?:struct|class|enum|protocol|typealias|func|var|let)\s+)?([A-Za-z_]\w*)/g;

/** The modules that a line of code imports. */
export const importsOf = (line) => [...line.matchAll(IMPORT)].map((m) => m[1]);

const MODIFIERS = '(?:@\\w+(?:\\([^)]*\\))?\\s+|(?:public|package|internal|fileprivate|private|open|final|lazy|weak|unowned|nonisolated)(?:\\(\\w+\\))?\\s+)*';
const STATIC_VAR = new RegExp(`^\\s*${MODIFIERS}static\\s+${MODIFIERS}var\\s`);
const GLOBAL_VAR = new RegExp(`^\\s*${MODIFIERS}var\\s`);
const TYPE = new RegExp(`^\\s*${MODIFIERS}(?:indirect\\s+)?(class|struct|enum|actor|protocol)\\s+([A-Z]\\w*)`);

/** Whether the declaration that starts in this line stores a value: no getter follows its type. */
function isStored(lines, n) {
  const declaration = lines.slice(n, n + 3).join('\n');
  const body = /^[^={\n]*(?:\n\s*)?\{([^}]*)/.exec(declaration);
  return !body || /^\s*(?:didSet|willSet)\b/.test(body[1]);
}

/** The brace depth at the start of each line. */
function depths(lines) {
  let depth = 0;
  return lines.map((line) => {
    const before = depth;
    for (const c of line) if (c === '{') depth++;
      else if (c === '}') depth--;
    return before;
  });
}

// --- the check -------------------------------------------------------------------------------

function swiftFiles(root, dir) {
  const full = path.join(root, dir);
  if (!existsSync(full)) return [];
  return readdirSync(full, { withFileTypes: true })
    .sort((a, b) => (a.name < b.name ? -1 : 1))
    .flatMap((e) => (e.name.startsWith('.') ? [] : e.isDirectory() ? swiftFiles(root, `${dir}/${e.name}`) : e.name.endsWith('.swift') ? [`${dir}/${e.name}`] : []));
}

/** Where a file belongs: { path, area, module }; module is null outside the modules of D3. */
export function placeOf(file) {
  const parts = file.split('/');
  if (parts[1] === 'Sources') return { path: file, area: 'Sources', module: parts[2] };
  if (parts[1] === 'Apple' && parts[2] === 'Sources') return { path: file, area: 'Apple', module: parts[3] };
  return { path: file, area: parts[1], module: null };
}

function allowedImports(place) {
  if (place.module !== HARNESS) return IMPORTS[place.module];
  if (place.path.startsWith(`ios/Sources/${HARNESS}/Steps/`)) return STEP_IMPORTS;
  if (place.path.startsWith(`ios/Sources/${HARNESS}/Devices/Model/`)) return MODEL_IMPORTS;
  return IMPORTS[HARNESS];
}

/** The findings in one file. `known`: what the check knows of all files, { classes, agentTypes }. */
function checkFile(place, lines, known) {
  const findings = [];
  const add = (n, rule, message) => findings.push(`${place.path}:${n + 1}: ${rule}: ${message}`);

  if (place.module !== null) {
    const allowed = allowedImports(place);
    if (!allowed) add(0, 'module', `${place.module} has no row in the table of D3 (ios/scripts/check-boundaries.mjs)`);
    lines.forEach((line, n) => {
      for (const name of importsOf(line)) {
        if (allowed && !allowed.includes(name)) add(n, 'import', `${place.module}${allowed === STEP_IMPORTS ? '/Steps' : ''} may not import ${name}: ${allowed.join(', ')}`);
      }
      if (/@_exported\b/.test(line)) add(n, 'import', 'no module hands on another one with @_exported: each file imports what it uses');
    });
  }

  for (const r of NAMES) {
    if (!(r.where ? r.where(place) : r.in.includes(place.module)) || r.except?.(place.path)) continue;
    lines.forEach((line, n) => {
      const m = r.pattern.exec(line);
      if (m) add(n, r.rule, `${m[0].trim()}: ${r.why}`);
    });
  }

  // Nothing of the app outlives its AppGraph (D6.5). SunshineApple is the real platform, and the
  // app target's main.swift starts the program.
  if (place.module !== APPLE && place.module !== null) {
    const depth = depths(lines);
    const outlives = 'everything lives in AppGraph, so that a new graph is a new app (D6.5)';
    lines.forEach((line, n) => {
      if (STATIC_VAR.test(line) && isStored(lines, n)) add(n, 'static var', outlives);
      if (depth[n] === 0 && GLOBAL_VAR.test(line) && isStored(lines, n)) add(n, 'global var', outlives);
      if (/nonisolated\s*\(\s*unsafe\s*\)/.test(line)) add(n, 'nonisolated(unsafe)', 'the compiler shall see every shared state');
      const constant = /\bstatic\s+let\s+(\w+)\s*(?::\s*([A-Z]\w*))?\s*(?:=\s*([A-Z]\w*)\s*\()?/.exec(line);
      if (constant && (constant[1] === 'shared' || known.classes.has(constant[2]) || known.classes.has(constant[3]))) add(n, 'singleton', `static let ${constant[1]}: ${outlives}`);
    });
  }

  // A test id is written once, in TestIDs.swift.
  if (APP_MODULES.includes(place.module) && place.path !== `ios/Sources/${PRESENTATION}/TestIDs.swift`) {
    lines.forEach((line, n) => {
      if (/accessibilityIdentifier\s*(?:\(\s*|=\s*)#*"/.test(line) || /(?<!\w)TestID\s*\(\s*(?:raw\s*:\s*)?#*"/.test(line)) add(n, 'test id', 'takes a TestID of Presentation/TestIDs.swift, no text');
    });
  }

  // The harness reaches the agent through Side alone, but for the model device, which is the agent
  // and the app in the driver's process.
  if (place.module === HARNESS && !place.path.startsWith(`ios/Sources/${HARNESS}/Devices/Model/`)) {
    lines.forEach((line, n) => {
      for (const m of line.matchAll(/(?<![\w.])[A-Z]\w*/g)) if (known.agentTypes.has(m[0])) add(n, 'side', `${m[0]} of ${AGENT}: the harness reaches the agent through Side alone (D3)`);
    });
  }
  return findings;
}

/** The findings of a repository, one text each. */
export function check(root) {
  const files = ['Sources', 'Apple', 'App', 'Hands'].flatMap((d) => swiftFiles(root, `ios/${d}`));
  const read = files
    .filter((f) => path.basename(f) !== 'Package.swift')
    .map((f) => ({ place: placeOf(f), lines: codeOf(readFileSync(path.join(root, f), 'utf8')).split('\n') }))
    .filter(({ place }) => !C_TARGETS.includes(place.module));

  const known = { classes: new Set(), agentTypes: new Set() };
  for (const { place, lines } of read) {
    const depth = depths(lines);
    const behindSide = place.module === AGENT && !/^ios\/Sources\/SunshineAgent\/(?:Side|Link)(?:\/|\.swift$)/.test(place.path);
    lines.forEach((line, n) => {
      const m = TYPE.exec(line);
      if (m?.[1] === 'class' || m?.[1] === 'actor') known.classes.add(m[2]);
      if (m && behindSide && depth[n] === 0 && /\b(?:public|open|package)\b/.test(line)) known.agentTypes.add(m[2]);
    });
  }

  const findings = read.flatMap(({ place, lines }) => checkFile(place, lines, known));
  for (const manifest of ['ios/Package.swift', 'ios/Apple/Package.swift']) {
    if (!existsSync(path.join(root, manifest))) continue;
    codeOf(readFileSync(path.join(root, manifest), 'utf8')).split('\n').forEach((line, n) => {
      if (/\bunsafeFlags\b/.test(line)) findings.push(`${manifest}:${n + 1}: manifest: unsafeFlags: no target is built with flags that SwiftPM does not check`);
      if (/\.package\s*\(\s*(?:name\s*:\s*"[^"]*"\s*,\s*)?(?:url|id)\s*:/.test(line)) findings.push(`${manifest}:${n + 1}: manifest: no package from outside (design D1)`);
    });
  }
  return findings;
}

async function main(argv) {
  const args = parseArgs(argv);
  if (!existsSync(path.join(args.root, 'ios', 'Sources'))) throw new UsageError(`${args.root} holds no ios/Sources/`);
  const findings = check(args.root);
  for (const f of findings) console.log(f);
  console.log(`check-boundaries: ${findings.length ? `${findings.length} finding${findings.length === 1 ? '' : 's'}` : 'fine'}`);
  return findings.length ? 1 : 0;
}

run(main, import.meta.url);
