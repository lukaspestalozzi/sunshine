// The parser of STEPS.md: what it reads from the real file, and that it fails loudly on anything
// it cannot read.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { matchStep, parseStepsDoc, parseTileSets, vocabularyJson, VocabularyError } from '../lib/steps-doc.mjs';
import { STEPS, makeRoot, replaceOnce, runTool } from './helpers.mjs';

const TILE_SETS = ['T-ELE', 'T-INT', 'T-INT-O', 'T-LAU', 'T-LAU-O'];
const load = (text = STEPS) => parseStepsDoc(text, { tileSets: TILE_SETS });
const vocabulary = load();

const ROW_20 = '| 20 | `the terrain is a plain at {height}` | Synthetic: every position has that height. Replaces the terrain given before. | 0 | all |';
const ROW_4_START = '| 4 | `the clock reaches {instant}` |';
const addRowAfterStep4 = (row) => {
  const at = STEPS.indexOf(ROW_4_START);
  const end = STEPS.indexOf('\n', at);
  return `${STEPS.slice(0, end + 1)}${row}\n${STEPS.slice(end + 1)}`;
};
const failsWith = (text, pattern) => {
  assert.throws(() => load(text), (e) => {
    assert.ok(e instanceof VocabularyError, String(e));
    assert.match(e.message, pattern);
    return true;
  });
};

test('the real STEPS.md: 251 steps, 28 types, 20 enumerations, 142 test ids', () => {
  const json = vocabularyJson(vocabulary);
  assert.deepEqual(json.counts, { steps: 251, types: 28, enumerations: 20, testIds: 142, namedPositions: 12 });
  assert.equal(json.version, '1.7');
  assert.equal(json.specDraft, '0.15');
  assert.equal(json.retiredNumbers.length, 13);
  assert.equal(Math.max(...json.steps.map((s) => s.number)), 264);
  assert.equal(json.works.length, 8);
});

test('a step carries its number, pattern, section, platforms, clock, table and tags', () => {
  const json = vocabularyJson(vocabulary);
  const step = (n) => json.steps.find((s) => s.number === n);
  assert.deepEqual(
    { ...step(18), description: undefined },
    {
      number: 18, pattern: '{requests} is/are answered with these places:', section: '6.2', sectionTitle: 'Network and servers',
      table: 'meaning', on: ['android', 'ios', 'web'], s: '0', settle: 'never', advancesClock: false, parameters: ['requests'],
      dataTable: { required: ['osm', 'lat', 'lon'], optional: ['key', 'value', 'type', 'name', 'street', 'housenumber', 'city', 'county', 'state', 'countrycode', 'extent'], atLeastOne: false },
      timing: false, needsEmulator: false, deviceOn: [], deviceTag: null, toleranceForms: null, description: undefined,
    },
  );
  assert.equal(step(36).dataTable.sameAsStep, 18);
  assert.deepEqual(step(110).dataTable, { required: [], optional: ['title', 'line', 'distance'], atLeastOne: true });
  assert.equal(step(100).table, 'check');
  assert.deepEqual(step(6).on, ['android', 'ios']);
  assert.deepEqual(step(70).on, ['android', 'web']);
  assert.deepEqual(step(39).on, ['ios']);
  assert.equal(step(51).settle, 'always');
  assert.equal(step(79).settle, 'conditional');
  assert.equal(step(79).s, '0; σ for `#location-button` and a search result (`#search-result-<n>` or a part of it)');
  assert.equal(step(3).settle, 'never');
  assert.equal(step(3).advancesClock, true);
  assert.equal(step(94).s, '+1 s');
  assert.equal(step(1).s, 'sets');
  assert.deepEqual(json.steps.filter((s) => s.timing).map((s) => s.number), [194, 195, 196, 197, 198]);
  assert.deepEqual(json.steps.filter((s) => s.needsEmulator).map((s) => s.number).sort((a, b) => a - b), [30, 60, 181, 182, 183, 184, 211, 212, 213, 219, 244, 245, 252, 253, 259, 263]);
  assert.deepEqual(json.steps.filter((s) => s.deviceTag).map((s) => [s.number, s.deviceTag.tag]), [[44, '@window-<w>x<h>'], [211, '@android-<n>'], [212, '@no-play-services'], [216, '@browser-<engine>']]);
  assert.deepEqual(json.steps.filter((s) => s.dataTable).map((s) => s.number).sort((a, b) => a - b), [18, 21, 24, 33, 36, 103, 104, 105, 110, 123, 184, 262, 264]);
  assert.deepEqual(step(66).parameters, ['n', 'point']);
});

test('the enumerations carry their values and the platforms of a value', () => {
  const json = vocabularyJson(vocabulary);
  const values = (name) => json.enumerations.find((e) => e.name === name).values;
  assert.deepEqual(values('state').map((v) => v.value), ['sun', 'shade', 'night', 'unknown', 'not computed']);
  assert.deepEqual(values('answer').filter((v) => v.only), [
    { value: 'allows access once', only: ['ios'] },
    { value: 'refuses', only: ['android', 'web'] },
    { value: 'closes the prompt without deciding', only: ['web'] },
  ]);
  assert.deepEqual(values('access').filter((v) => v.only), [
    { value: 'precise for this session only', only: ['ios'] },
    { value: 'refused', only: ['android', 'web'] },
  ]);
  assert.deepEqual(values('accuracy').map((v) => v.value), ['with an accuracy of {distance}']);
  assert.equal(values('setting').find((v) => v.value === 'screen reader').only, null);
  assert.equal(values('work').length, 8);
  assert.deepEqual(values('computation').map((v) => v.value), ['Sun & shade computation', 'Sun & shade computations', 'horizon computation', 'horizon computations']);
  assert.equal(values('role').length, 8);
});

test('the test ids carry their screen, rule and platforms', () => {
  const json = vocabularyJson(vocabulary);
  const id = (x) => json.testIds.find((t) => t.id === x);
  assert.deepEqual(id('slowed-notice'), { id: 'slowed-notice', pattern: '^slowed-notice$', screen: 'Map screen (VIEW-1)', element: 'The slowed notice', rule: 'STATE-2', on: ['web'] });
  assert.deepEqual(id('region-<n>-status').on, ['android', 'ios']);
  assert.equal(id('region-<n>-status').pattern, '^region-[1-9][0-9]*-status$');
  assert.equal(id('choice-option-<option>').pattern, '^choice-option-[a-z0-9]+(?:-[a-z0-9]+)*$');
  assert.equal(json.readableStates.length, 12);
});

test('the tile sets are read from SETS.md', () => {
  assert.deepEqual(parseTileSets('| Set | Kind |\n| --- | --- |\n| T-ELE | points |\n| T-INT-O | overlay |\n| other | x |\n| T-ELE | again |\n'), ['T-ELE', 'T-INT-O']);
});

test('vocabulary.mjs --json prints the vocabulary; a STEPS.md that cannot be read gives exit code 2', () => {
  let r = runTool('vocabulary.mjs', ['--json']);
  assert.equal(r.status, 0, r.stderr);
  const json = JSON.parse(r.stdout);
  assert.equal(json.steps.length, 251);
  assert.equal(json.testIds.length, 142);
  r = runTool('vocabulary.mjs', []);
  assert.equal(r.status, 0);
  assert.match(r.stdout, /251 steps, 28 parameter types, 20 enumerations, 142 test ids/);
  const broken = makeRoot({ steps: replaceOnce(STEPS, ROW_20, ROW_20.replace('| 0 | all |', '| 0 | everywhere |')) });
  r = runTool('vocabulary.mjs', ['--root', broken, '--json']);
  assert.equal(r.status, 2);
  assert.equal(r.stdout, '');
  assert.match(r.stderr, /STEPS\.md:\d+: step row "20": the On cell "everywhere"/);
});

// --- it fails loudly ---------------------------------------------------------------------------

test('fails: a step row with an unknown S cell', () => failsWith(replaceOnce(STEPS, ROW_20, ROW_20.replace('| 0 | all |', '| 1 | all |')), /step row "20": the S cell "1"/));
test('fails: a step row with an unknown On cell', () => failsWith(replaceOnce(STEPS, ROW_20, ROW_20.replace('| 0 | all |', '| 0 | android, linux |')), /step row "20": the On cell/));
test('fails: a step row whose number is no number', () => failsWith(replaceOnce(STEPS, ROW_20, ROW_20.replace('| 20 |', '| 20a |')), /step row "20a": the first cell is not a step number/));
test('fails: a step row whose pattern is not in backticks', () => failsWith(replaceOnce(STEPS, ROW_20, ROW_20.replace('`the terrain is a plain at {height}`', 'the terrain is a plain at {height}')), /step row "20": the pattern cell/));
test('fails: a step row with a cell too few', () => failsWith(replaceOnce(STEPS, ROW_20, ROW_20.replace('| 0 | all |', '| all |')), /:\d+: table row has 4 cells, its header has 5/));
test('fails: a step row that does not end with |', () => failsWith(replaceOnce(STEPS, ROW_20, ROW_20.slice(0, -2)), /table row does not end with "\|"/));
test('fails: a step number used twice', () => failsWith(replaceOnce(STEPS, ROW_20, ROW_20.replace('| 20 |', '| 19 |')), /step row "19": the number is used twice/));
test('fails: a retired step number', () => failsWith(replaceOnce(STEPS, ROW_20, ROW_20.replace('| 20 |', '| 189 |')), /step 189 uses a retired number/));
test('fails: a pattern with a parameter that section 3 does not define', () => failsWith(replaceOnce(STEPS, ROW_20, ROW_20.replace('{height}', '{altitude}')), /step 20 uses \{altitude\}, which section 3 does not define/));
test('fails: a pattern with an open parenthesis', () => failsWith(replaceOnce(STEPS, ROW_20, ROW_20.replace('at {height}', 'at {height}( or so')), /"\(" without "\)"/));
test('fails: the same pattern twice', () => failsWith(addRowAfterStep4('| 265 | `the app is launched` | Again. | σ | all |'), /steps 265 and 51 have the same pattern/));
test('fails: two patterns that match the same text', () => {
  failsWith(addRowAfterStep4('| 265 | `{duration} pass` | Again. | +d | all |'), /ambiguous patterns \(3\.1: no step text matches two patterns\): "300 ms pass" matches steps 3 and 265/);
  failsWith(addRowAfterStep4('| 265 | `the user taps {text}` | Again. | 0 | all |'), /ambiguous patterns .* matches steps 265 and 79|ambiguous patterns .* matches steps 79 and 265/);
  failsWith(addRowAfterStep4('| 265 | `{target} is shown( in {target})` | Again. | 0 | all |'), /ambiguous patterns/);
});
test('fails: a pattern that reads one text in two ways', () => {
  failsWith(addRowAfterStep4('| 265 | `the things are( {text})( {text})` | Odd. | 0 | all |'), /step 265 reads the text .* in 2 ways/);
});
test('fails: a table step that does not say its columns', () => failsWith(addRowAfterStep4('| 265 | `the things are:` | A table of things. | 0 | all |'), /step 265 takes a data table, but its row does not say/));
test('fails: a table step that no longer names a column', () => failsWith(STEPS.replace('Columns `setting`, `value`.', 'Columns `setting`, `wert`.'), /step 33: its row no longer names the column `value`/));
test('fails: a hand-read enumeration whose values changed', () => failsWith(STEPS.replace('| `{count}` | `no`;', '| `{count}` | `none`;'), /3\.3 \{count\}: the values changed/));
test('fails: a new type in 3.2', () => failsWith(STEPS.replace('| `{colour}` |', '| `{shade}` | A shade. | `dark` |\n| `{colour}` |'), /3\.2 defines the type \{shade\}, which tools\/spec\/lib\/types\.mjs does not implement/));
test('fails: a changed form of {point}', () => failsWith(STEPS.replace('| `the crosshair` | The map', '| `the cross` | The map'), /3\.5: the forms of \{point\} changed/));
test('fails: a changed form of {request}', () => failsWith(STEPS.replace('`{request}`, one request: `the first/last request to {server}`', '`{request}`, one request: `the first/latest request to {server}`'), /3\.6: the forms of \{request\} changed/));
test('fails: a platform remark of 3.3 in an unknown form', () => failsWith(STEPS.replace('`allows access once` (iOS)', '`allows access once` (iOS and web)'), /names a platform in a form that tools\/spec does not know/));
test('fails: a test id that is not in kebab case', () => failsWith(STEPS.replace('| `now-button` |', '| `Now_Button` |'), /10\.2: cannot read the test id/));
test('fails: a test id with an unknown placeholder', () => failsWith(STEPS.replace('| `region-<n>-name` |', '| `region-<name>-name` |'), /10\.2: cannot read the test id/));
test('fails: a test id listed twice', () => failsWith(STEPS.replace('| `now-button` |', '| `map` |'), /10\.2: the test id map is listed twice/));
test('fails: a test id with an unknown On cell', () => failsWith(STEPS.replace('| `now-button` | `Now` | INFO-4 | all |', '| `now-button` | `Now` | INFO-4 | ios |'), /test id now-button: the On cell "ios"/));
test('the device steps of Android are those that 4.8 names: 83 steps in 7 groups', () => {
  const json = vocabularyJson(vocabulary);
  const device = json.steps.filter((s) => s.deviceOn.includes('android')).map((s) => s.number).sort((a, b) => a - b);
  assert.deepEqual(device, [
    25, 26, 27, 28, 29, 30, 31, 38, 42, 43, 44, 45, 46, 48, 49, 54, 55, 56, 57, 58, 59, 60, 61, 81, 87, 101, 119,
    124, 125, 126, 127, 128, 129, 130, 131, 132, 133, 134, 135, 136, 137, 138, 139, 140, 143, 144, 145, 146,
    181, 182, 183, 184, 185, 186, 187, 188, 190, 203, 209, 211, 212, 213, 219, 226, 227, 228, 229, 230, 232, 233,
    235, 238, 239, 240, 244, 245, 250, 252, 253, 254, 256, 259, 263,
  ]);
  assert.deepEqual(json.deviceSteps, { android: device });
  // every step that needs the emulator is a device step; the launch, a tap and the network are none
  for (const s of json.steps) if (s.needsEmulator) assert.ok(s.deviceOn.includes('android'), `step ${s.number}`);
  for (const n of [5, 51, 52, 79, 100, 102, 111]) assert.deepEqual(json.steps.find((s) => s.number === n).deviceOn, [], `step ${n}`);
  // step 193 is of 6.15 and not available on Android
  assert.deepEqual(json.steps.find((s) => s.number === 193).deviceOn, []);
});

test('fails: the sentence of the device steps is gone', () => failsWith(STEPS.replace('The device steps are:', 'Device steps:'), /4\.8: the sentence "The device steps are/));
test('fails: a device step that section 6 does not have', () => failsWith(STEPS.replace('(38, 42 and 43)', '(38, 42 and 999)'), /4\.8 names step 999 as a device step/));
test('fails: a device step that is not available on Android', () => failsWith(STEPS.replace('(38, 42 and 43)', '(38, 42 and 216)'), /step 216 as a device step, but it is not available on Android/));
test('fails: a range of device steps without its ends', () => failsWith(STEPS.replace('143 to 146', '143 to 999'), /143 to 999 are no range/));
test('fails: every step of a section that has none on Android', () => failsWith(STEPS.replace('every step of 6.15', 'every step of 6.99'), /every step of 6\.99/));
test('fails: the device steps leave the steps that need the emulator out', () => failsWith(STEPS.replace('The device steps are: the steps that need the emulator;', 'The device steps are:'), /do not name "the steps that need the emulator"/));
test('fails: the sentence of the emulator steps is gone', () => failsWith(STEPS.replace('These steps run on the emulator only:', 'These steps need the emulator:'), /4\.8: the sentence/));
test('fails: an emulator step that section 6 does not have', () => failsWith(STEPS.replace('only: 30, 181,', 'only: 30, 999,'), /4\.8 names step 999/));
test('fails: a changed device tag row', () => failsWith(STEPS.replace('| `@no-play-services` |', '| `@no-gms` |'), /2\.7: the device tag row changed/));
test('fails: a step that this tool knows by number has another pattern', () => failsWith(STEPS.replace('| 211 | `the device runs Android {n}` |', '| 211 | `the device runs Android version {n}` |'), /step 211 .* tools\/spec was written for "the device runs Android \{n\}"/));
test('fails: a new step with a tolerance that this tool does not know', () => failsWith(addRowAfterStep4('| 265 | `the clock shows {time}( {tolerance})` | New. | 0 | all |'), /step 265 takes a \{tolerance\}/));
test('fails: no tile sets', () => assert.throws(() => parseStepsDoc(STEPS, { tileSets: [] }), /no tile set names given/));
test('fails: every problem is listed, not only the first', () => {
  const text = replaceOnce(STEPS, ROW_20, ROW_20.replace('| 0 | all |', '| 1 | all |')).replace('| `now-button` |', '| `Now_Button` |');
  assert.throws(() => load(text), (e) => e.problems.length === 2);
});

test('a run may add a step at the end of a table (7.5): it is read like the others', () => {
  const v = load(addRowAfterStep4('| 265 | `the clock shows the lines:` | New. Columns `line`, `colour`. | 0 | web |'));
  assert.equal(v.steps.length, 252);
  const st = v.byNumber.get(265);
  assert.deepEqual(st.on, ['web']);
  assert.deepEqual(st.dataTable, { required: ['line', 'colour'], optional: [], atLeastOne: false });
  assert.equal(matchStep(v, 'the clock shows the lines:')[0].step.number, 265);
});

test('a new value of an enumeration in 3.3 is read from the document', () => {
  const v = load(STEPS.replace('| `{dir}` | `left`; `right`; `up`; `down`', '| `{dir}` | `left`; `right`; `up`; `down`; `north-east`'));
  assert.equal(matchStep(v, 'the user flings the map north-east')[0].step.number, 65);
  assert.equal(matchStep(vocabulary, 'the user flings the map north-east').length, 0);
});

// --- the examples of STEPS.md ------------------------------------------------------------------

test('the step texts that the prose of STEPS.md writes out match their steps', () => {
  const expected = {
    '5 s pass': 3, // 5.6
    'the clock reaches 0.1 s after the first request for the search `eig`': 4,
    'the app is launched': 51,
    'the case `ref-60`': 199,
  };
  for (const [text, number] of Object.entries(expected)) {
    const hits = matchStep(vocabulary, text);
    assert.deepEqual(hits.map((h) => h.step.number), [number], text);
  }
});
