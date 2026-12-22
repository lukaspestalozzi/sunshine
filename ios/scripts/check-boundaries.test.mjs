// The tests of check-boundaries.mjs: every rule of D3 and D6.5 with a file that breaks it, and
// what it must let through.
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, describe, test } from 'node:test';
import { DEFAULT_ROOT } from '../../tools/spec/lib/cli.mjs';
import { check, codeOf, IMPORTS, importsOf, NAMES } from './check-boundaries.mjs';

const made = [];
after(() => {
  for (const dir of made) rmSync(dir, { recursive: true, force: true });
});

/** The findings of a repository that holds these files, { path under ios/: text }. */
function findings(files) {
  const root = mkdtempSync(path.join(os.tmpdir(), 'boundaries-'));
  made.push(root);
  mkdirSync(path.join(root, 'ios/Sources'), { recursive: true });
  for (const [file, text] of Object.entries(files)) {
    const full = path.join(root, 'ios', file);
    mkdirSync(path.dirname(full), { recursive: true });
    writeFileSync(full, text);
  }
  return check(root);
}

const place = (module) => (['SunshineUI', 'SunshineApple', 'SunshineAgentApple'].includes(module) ? `Apple/Sources/${module}` : `Sources/${module}`);
const rules = (list) => [...new Set(list.map((f) => f.split(': ')[1]))];
const inModule = (module, code, file = 'File.swift') => findings({ [`${place(module)}/${file}`]: code });

test('the repository itself keeps the boundaries', () => {
  assert.deepEqual(check(DEFAULT_ROOT), []);
});

describe('the import table', () => {
  // The table of D3, written a second time: a change of one of the two must be a change of both.
  const table = {
    SunshineCore: 'CWebPDecoder Foundation',
    SunshinePlatform: 'SunshineCore CSQLite Foundation Synchronization',
    SunshineData: 'SunshineCore SunshinePlatform Foundation',
    SunshineEngine: 'SunshineCore SunshinePlatform SunshineData Foundation',
    SunshineState: 'SunshineCore SunshinePlatform SunshineData SunshineEngine Foundation Observation',
    SunshinePresentation: 'SunshineCore SunshinePlatform SunshineState Foundation Observation',
    SunshineApp: 'SunshineCore SunshinePlatform SunshineData SunshineEngine SunshineState SunshinePresentation Foundation Observation',
    SunshineUI: 'SunshineCore SunshinePresentation SwiftUI UIKit QuartzCore',
    SunshineApple: 'SunshineCore SunshinePlatform SunshineApp Foundation Synchronization UIKit CoreLocation Network BackgroundTasks',
    SunshineAgent: 'SunshineCore SunshinePlatform SunshineData SunshineEngine SunshineState SunshinePresentation SunshineApp Foundation Synchronization',
    SunshineAgentApple: 'SunshineCore SunshinePlatform SunshineAgent SunshineApple SunshineUI Foundation Synchronization UIKit',
    SunshineHarness: 'SunshineCore SunshinePlatform SunshineAgent CWebPEncoder Foundation Synchronization',
    'sunshine-test': 'SunshineHarness Foundation',
  };
  const everything = [...new Set(Object.values(table).flatMap((t) => t.split(' '))), 'SunshineHarness', 'Combine', 'WebKit', 'MapKit', 'Dispatch', 'Glibc', 'Darwin', 'FoundationNetworking', 'UserNotifications', 'CoreMotion'];

  test('holds every module', () => assert.deepEqual(Object.keys(IMPORTS).sort(), Object.keys(table).sort()));
  for (const [module, allowed] of Object.entries(table)) {
    test(`${module} imports its row and nothing else`, () => {
      const names = allowed.split(' ');
      const fine = inModule(module, names.map((n) => `import ${n}\n`).join(''));
      assert.deepEqual(fine.filter((f) => f.includes(': import: ')), []);
      for (const name of new Set(everything)) {
        if (names.includes(name)) continue;
        const found = inModule(module, `// a line\nimport ${name}\n`);
        assert.ok(found.some((f) => f.startsWith(`ios/${place(module)}/File.swift:2: import: ${module} may not import ${name}`)), `${module} imports ${name}`);
      }
    });
  }

  test('a module that the table does not know fails', () => {
    assert.deepEqual(rules(inModule('SunshineExtra', 'let a = 1\n')), ['module']);
  });
  test('reads every form of an import', () => {
    assert.deepEqual(importsOf('import A'), ['A']);
    assert.deepEqual(importsOf('  @testable import A; import B'), ['A', 'B']);
    assert.deepEqual(importsOf('@preconcurrency public import struct Foundation.Date'), ['Foundation']);
    assert.deepEqual(importsOf('@_spi(Testing) import A'), ['A']);
    assert.deepEqual(importsOf('let important = 1'), []);
  });
  test('no module hands on another one', () => {
    assert.deepEqual(rules(inModule('SunshineData', '@_exported import SunshineCore\n')), ['import']);
  });
  test('a step imports only Core, the agent and Foundation', () => {
    assert.deepEqual(inModule('SunshineHarness', 'import Foundation\nimport SunshineAgent\nimport SunshineCore\n', 'Steps/Base.swift'), []);
    for (const name of ['SunshinePlatform', 'SunshineApp', 'SunshineState', 'SunshinePresentation', 'CWebPEncoder']) {
      assert.deepEqual(rules(inModule('SunshineHarness', `import ${name}\n`, 'Steps/Base.swift')), ['import'], name);
    }
  });
  test('of the harness, only the model device imports the app', () => {
    for (const name of ['SunshineApp', 'SunshineState', 'SunshinePresentation']) {
      assert.deepEqual(inModule('SunshineHarness', `import ${name}\n`, 'Devices/Model/ModelDevice.swift'), []);
      assert.deepEqual(rules(inModule('SunshineHarness', `import ${name}\n`, 'Devices/Device.swift')), ['import'], name);
      assert.deepEqual(rules(inModule('SunshineHarness', `import ${name}\n`, 'World/World.swift')), ['import'], name);
    }
    assert.deepEqual(rules(inModule('SunshineHarness', 'import SunshineEngine\n', 'Devices/Model/ModelDevice.swift')), ['import']);
  });
});

describe('the forbidden names', () => {
  const behind = ['SunshineCore', 'SunshineData', 'SunshineEngine', 'SunshineState', 'SunshinePresentation', 'SunshineApp'];
  const app = [...behind, 'SunshinePlatform', 'SunshineUI'];
  // rule, the modules it holds in, code that breaks it, a module that it leaves alone (or none)
  const cases = [
    ['time', behind, ['let t = Date()', 'let t: Foundation.Date', 'ContinuousClock().now', 'clock_gettime(CLOCK_REALTIME, &t)'], 'SunshinePlatform'],
    ['time zone', behind, ['TimeZone(identifier: id)', 'Calendar(identifier: .gregorian)', 'DateComponents()'], 'SunshineHarness'],
    ['locale', behind, ['Locale(identifier: id)'], 'SunshineHarness'],
    ['formatter', behind, ['let f = DateFormatter()', 'NumberFormatter()', 'ISO8601DateFormatter()', 'String(format: "%02d", n)', 'n.formatted()', 'n.formatted(.number)', 'let s: any FormatStyle'], 'SunshineHarness'],
    ['files', behind, ['FileManager()', 'FileHandle(forReadingAtPath: p)'], 'SunshinePlatform'],
    ['settings store', behind, ['UserDefaults(suiteName: n)'], 'SunshineApple'],
    ['network', behind, ['URLSession(configuration: c)', 'URLRequest(url: u)'], 'SunshineApple'],
    ['process', behind, ['ProcessInfo().environment'], 'SunshineHarness'],
    ['threads', behind, ['DispatchQueue(label: l)', 'DispatchSource.makeTimerSource()', 'Thread { }', 'usleep(10)'], 'SunshinePlatform'],
    ['timer', behind, ['Timer(timeInterval: 1, repeats: false) { _ in }', 'RunLoop()'], 'SunshineApple'],
    ['random', behind, ['var g = SystemRandomNumberGenerator()', 'Int.random(in: 0..<3)', 'list.randomElement()', 'list.shuffled()', 'UUID()'], 'SunshineHarness'],
    ['concurrency', [...behind, 'SunshineUI'], ['Task { }', 'func f() async { }', 'await f()', 'actor Store {', 'try? await Task.sleep(for: d)'], 'SunshineHarness'],
    ['sqlite', app.filter((m) => m !== 'SunshinePlatform'), ['sqlite3_open(path, &db)', 'let ok = sqlite3_step(s)'], 'SunshinePlatform'],
    ['print', app, ['print("here")', 'print (value)', 'debugPrint(value)', 'NSLog("here")'], 'SunshineHarness'],
    ['singleton', [...behind, 'SunshineUI'], ['Store.shared.read()', 'Defaults.standard', 'Files.default', 'Zone.current'], 'SunshineApple'],
    ['heading', [...app, 'SunshineApple', 'SunshineAgentApple'], ['manager.startUpdatingHeading()'], null],
    ['notifications', [...app, 'SunshineApple'], ['UNUserNotificationCenter.current()'], null],
    ['test build', [...app, 'SunshineApple'], ['#if HARNESS', 'SunshineAgent.start()'], 'SunshineAgentApple'],
    ['unchecked', [...behind, 'SunshineUI', 'SunshineApple', 'SunshineAgent', 'SunshineAgentApple', 'SunshineHarness'], ['final class A: @unchecked Sendable {}'], 'SunshinePlatform'],
    ['platform in a view', ['SunshineUI'], ['URLSession()', 'CLLocationManager()', 'UserDefaults()', 'FileManager()', 'Timer()', 'DispatchQueue(label: l)', '@AppStorage(key) var a = 1', '@SceneStorage(key) var a = 1'], 'SunshineApple'],
    ['motion', ['SunshineUI'], ['withAnimation { }', '.animation(.default, value: v)'], 'SunshineAgentApple'],
    ['gesture recogniser', ['SunshineUI'], ['final class Pan: UIPanGestureRecognizer {}', 'UITapGestureRecognizer()'], 'SunshineAgentApple'],
    ['SwiftUI gesture', ['SunshineUI'], ['.onTapGesture { }', '.gesture(drag)', '.onLongPressGesture { }'], null],
    ['SwiftUI container', ['SunshineUI'], ['NavigationStack { }', 'List(rows) { row in }', 'Form { }', 'TabView { }', '.sheet(isPresented: $shown) { }', '.alert(title, isPresented: $shown) { }', '.task { }'], null],
    ['window size', ['SunshineUI'], ['GeometryReader { proxy in }'], null],
  ];

  test('every rule has its test', () => assert.deepEqual([...new Set(NAMES.map((n) => n.rule))].sort(), cases.map((c) => c[0]).sort()));
  for (const [rule, modules, lines, free] of cases) {
    test(rule, () => {
      for (const module of modules) {
        for (const line of lines) {
          const found = inModule(module, `// one\nfunc f() {\n  ${line}\n}\n`);
          assert.ok(found.some((f) => f.startsWith(`ios/${place(module)}/File.swift:3: ${rule}: `)), `${module}: ${line}\n${found.join('\n')}`);
          assert.deepEqual(rules(inModule(module, `// ${line}\nlet text = "${line.replaceAll('"', "'")}"\n`)).filter((r) => r === rule), [], `${module}: ${line} in a comment and a text`);
        }
      }
      if (free) for (const line of lines) assert.ok(!rules(inModule(free, `${line}\n`)).includes(rule), `${free} may: ${line}`);
    });
  }

  test('leaves names alone that only look alike', () => {
    const fine = ['let d: CivilDate', 'platform.tasks.compute(label, .selected, work, then: done)', 'let task: BackgroundTask', 'case current, standard', 'x.print()', 'model.currentTask', 'let a = position.current', 'struct DatePickerModel {}', 'let mapTimer = 1'];
    for (const module of behind) assert.deepEqual(inModule(module, `func f() {\n${fine.join('\n')}\n}\n`), [], module);
  });
  test('the files that a rule leaves out', () => {
    assert.deepEqual(inModule('SunshineUI', 'withAnimation { }\n', 'Look/Motion.swift'), []);
    assert.deepEqual(inModule('SunshineUI', 'final class Edge: UIScreenEdgePanGestureRecognizer {}\n', 'Look/Pages.swift'), []);
    assert.deepEqual(inModule('SunshineUI', 'GeometryReader { proxy in }\n', 'Look/WindowReader.swift'), []);
    assert.deepEqual(rules(inModule('SunshineUI', 'withAnimation { }\n', 'Look/Pages.swift')), ['motion']);
  });
  test('the app target knows the test build in main.swift alone', () => {
    assert.deepEqual(findings({ 'App/main.swift': '#if HARNESS\nimport SunshineAgentApple\n#endif\n' }), []);
    assert.deepEqual(rules(findings({ 'App/Other.swift': '#if HARNESS\n#endif\n' })), ['test build']);
    assert.deepEqual(rules(findings({ 'Apple/Tests/SunshineAppleTests/A.swift': 'import SunshineAgent\n' })), ['test build']);
    assert.deepEqual(findings({ 'Hands/Hands.swift': 'import SunshineAgent\n' }), []);
  });
});

describe('nothing outlives AppGraph', () => {
  const stateful = ['SunshineCore', 'SunshinePlatform', 'SunshineData', 'SunshineEngine', 'SunshineState', 'SunshinePresentation', 'SunshineApp', 'SunshineUI', 'SunshineAgent', 'SunshineAgentApple', 'SunshineHarness'];
  const bad = [
    ['static var', 'enum A {\n  static var count = 0\n}'],
    ['static var', 'enum A {\n  @MainActor public static var count: Int = 0\n}'],
    ['static var', 'enum A {\n  static var count: Int?\n  func f() { }\n}'],
    ['static var', 'enum A {\n  static var count: Int = 0 { didSet { } }\n}'],
    ['global var', 'var count = 0'],
    ['global var', '@MainActor private var count: Int?\nfunc f() { }'],
    ['nonisolated(unsafe)', 'struct A {\n  nonisolated(unsafe) let a: B\n}'],
    ['singleton', 'struct A {\n  static let shared = A()\n}'],
    ['singleton', 'final class Store {\n  static let one = Store()\n}'],
    ['singleton', 'final class Store {\n  static let one: Store = .init()\n}'],
  ];
  for (const [rule, code] of bad) {
    test(`${rule}: ${code.split('\n').at(code.startsWith('enum') || code.startsWith('struct') || code.startsWith('final') ? 1 : 0).trim()}`, () => {
      for (const module of stateful) assert.deepEqual(rules(inModule(module, `${code}\n`)), [rule], module);
      assert.deepEqual(inModule('SunshineApple', `${code}\n`), []);
      assert.deepEqual(findings({ 'App/main.swift': `${code}\n` }), []);
    });
  }
  test('lets constants and computed values through', () => {
    const fine = 'struct A {\n  static let limit = 20\n  static let zero = A()\n  static var all: [Int] { [1] }\n  static var one: Int\n  { 1 }\n  var own = 0\n}\nvar computed: Int { 3 }\nfunc f() {\n  var local = 1\n}\n';
    for (const module of stateful) assert.deepEqual(inModule(module, fine), [], module);
  });
});

describe('test ids', () => {
  test('are written in TestIDs.swift alone', () => {
    assert.deepEqual(rules(inModule('SunshineUI', 'view.accessibilityIdentifier("map")\n')), ['test id']);
    assert.deepEqual(rules(inModule('SunshineUI', 'accessibilityIdentifier = "map"\n')), ['test id']);
    assert.deepEqual(rules(inModule('SunshinePresentation', 'let id = TestID(raw: "map")\n')), ['test id']);
    assert.deepEqual(rules(inModule('SunshineState', 'let id = TestID("map")\n')), ['test id']);
    assert.deepEqual(inModule('SunshinePresentation', 'extension TestID { static let map = TestID(raw: "map") }\n', 'TestIDs.swift'), []);
    assert.deepEqual(inModule('SunshineUI', 'view.accessibilityIdentifier(element.id.raw)\n'), []);
  });
});

describe('the harness and the agent', () => {
  const agent = {
    'Sources/SunshineAgent/Simulated/SimulatedClock.swift': '@MainActor public final class SimulatedClock {\n  public struct Entry {}\n}\nstruct Inner {}\n',
    'Sources/SunshineAgent/Side/Messages.swift': 'public struct LocationCommand {}\n',
    'Sources/SunshineAgent/Link/Link.swift': 'public final class LinkServer {}\n',
  };
  test('the harness names no type of the agent beside those of Side and the link', () => {
    assert.deepEqual(rules(findings({ ...agent, 'Sources/SunshineHarness/World/Clock.swift': 'let clock: SimulatedClock\n' })), ['side']);
    assert.deepEqual(findings({ ...agent, 'Sources/SunshineHarness/World/Clock.swift': 'let a: LocationCommand, b: LinkServer, c: Entry, d: Inner\n' }), []);
    assert.deepEqual(findings({ ...agent, 'Sources/SunshineHarness/Devices/Model/ModelSide.swift': 'let clock: SimulatedClock\n' }), []);
  });
});

describe('the manifests', () => {
  test('have no flags and no package from outside', () => {
    assert.deepEqual(rules(findings({ 'Package.swift': 'let a = [.unsafeFlags(["-Ounchecked"])]\n' })), ['manifest']);
    assert.deepEqual(rules(findings({ 'Package.swift': '.package(url: "https://example.org/a", from: "1.0.0")\n' })), ['manifest']);
    assert.deepEqual(rules(findings({ 'Apple/Package.swift': '.package(name: "A", url: "https://example.org/a", exact: "1.0.0")\n' })), ['manifest']);
    assert.deepEqual(findings({ 'Apple/Package.swift': '.package(name: "Sunshine", path: "..")\n// unsafeFlags\n' }), []);
  });
});

describe('reading Swift', () => {
  const same = (code, expected) => {
    const read = codeOf(code);
    assert.equal(read.length, code.length);
    assert.equal(read.replace(/ +/g, ' '), expected);
  };
  test('blanks comments, nested ones too', () => {
    same('a // Date\nb', 'a \nb');
    same('a /* x /* Date */ y */ b', 'a b');
  });
  test('blanks the text of literals and keeps interpolated code', () => {
    same('f("Date")', 'f(" ")');
    same('f("a \\" Date")', 'f(" ")');
    same('f("a \\(Date()) Date \\(g("Date"))")', 'f(" (Date()) (g(" "))")');
    same('f(#"a \\(Date) "b" \\#(Date) "#)', 'f(#" (Date) "#)');
    same('f("""\n Date "x"\n """) + Date', 'f("""\n \n """) + Date');
  });
  test('an unfinished literal ends with its line', () => same('let r = /"/\nDate()', 'let r = /" \nDate()'));
});
