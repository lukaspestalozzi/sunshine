// The lint: the valid fixture passes, and each failure class fails with its own code.
// Each failure is the valid fixture with one change, so that nothing else can cause the finding.

import assert from 'node:assert/strict';
import path from 'node:path';
import { test } from 'node:test';
import { lintParsed, caseNames } from '../lib/lint-core.mjs';
import { parseSpec } from '../lib/spec-file.mjs';
import { loadVocabulary } from '../lib/steps-doc.mjs';
import { REPO, VALID, makeRoot, replaceOnce, runTool } from './helpers.mjs';

const vocabulary = loadVocabulary(REPO);
const cases = caseNames(REPO);

function lint(text, capability = 'fixture') {
  const spec = parseSpec(text, { file: 'spec.md', capability });
  lintParsed(spec, vocabulary, { cases });
  return spec;
}
const codes = (text, capability) => [...new Set(lint(text, capability).findings.map((f) => f.code))].sort();

const DOUBLE_TAP = '- WHEN the user double-taps the map at 100 pt right of the crosshair';
const LAUNCH_12 = '- GIVEN the app is launched showing 46.6863° N, 7.8632° E at map zoom 12';
const ZOOM_13 = '- THEN the map zoom is 13 (±0.01)';
const TAGS_ALL_FIRST = '#### Scenario: A double tap zooms in by one level about the tapped point\n@android @ios @web';
const OFFLINE_TAGS = '#### Scenario: The Offline maps entry opens its page\n@android @ios';
const SITE_TAGS = "#### Scenario: The website's settings hold no Offline maps entry\n@web";
const SITE_STEPS = '- GIVEN the browser is `WebKit`\n- AND the app is launched';

// [name, the codes of the findings, text in the valid fixture, its replacement]
const FAILURES = [
  // 2.1 the file
  ['the title is not `# <capability> Specification`', ['file-shape'], '# fixture Specification', '# Fixture'],
  ['the title names another capability than the folder', ['file-shape'], '# fixture Specification', '# other Specification'],
  ['no `## Purpose`', ['file-shape'], '## Purpose\n\n', ''],
  ['a purpose under 50 characters', ['purpose'], 'A small capability for the tests of tools/spec: every scenario here is written as STEPS.md section 2 says.', 'Too short a purpose.'],
  ['no `## Requirements`', ['file-shape'], '## Requirements\n\n', ''],
  ['no blank line after `## Requirements`', ['file-shape'], '## Requirements\n\n', '## Requirements\n'],
  ['another heading of level 2', ['heading'], '### Requirement: SKY-1 Sun position', '## Notes\n\n### Requirement: SKY-1 Sun position'],
  ['a heading of level 5', ['heading'], '### Requirement: SKY-1 Sun position', '##### Detail\n\n### Requirement: SKY-1 Sun position'],
  ['a `Scenario Outline`', ['heading'], '#### Scenario: The Offline maps entry opens its page', '#### Scenario Outline: The Offline maps entry opens its page'],
  ['a code block in a requirement text', ['code-block'], 'The first entry of `Settings` MUST be `Offline maps`.', 'The first entry of `Settings` MUST be `Offline maps`.\n```\ncode\n```'],
  ['a fenced scenario', ['code-block'], `${LAUNCH_12}\n`, `\`\`\`gherkin\n${LAUNCH_12}\n\`\`\`\n`],
  ['HTML in a requirement text', ['html'], 'A double tap MUST zoom in', 'A double tap MUST<br>zoom in'],
  ['HTML in a step', ['html', 'step-unknown'], ZOOM_13, '- THEN <b>the map zoom is 13</b>'],
  ['a `Background:` line', ['step-line'], LAUNCH_12, `Background:\n${LAUNCH_12}`],
  ['an `Examples:` line', ['step-line'], ZOOM_13, `${ZOOM_13}\nExamples:`],
  ['a tab', ['whitespace'], 'The first entry of `Settings`', 'The first entry\tof `Settings`'],
  ['white space at the end of a line', ['whitespace'], 'The first entry of `Settings` MUST be `Offline maps`.', 'The first entry of `Settings` MUST be `Offline maps`. '],
  // 2.2 requirements
  ['a requirement heading without an id', ['requirement-heading'], '### Requirement: SKY-1 Sun position', '### Requirement: Sun position'],
  ['a requirement heading with a lower-case id', ['requirement-heading'], '### Requirement: SKY-1 Sun position', '### Requirement: sky-1 Sun position'],
  ['a requirement title with a final period', ['requirement-heading'], '### Requirement: SKY-1 Sun position', '### Requirement: SKY-1 Sun position.'],
  ['a requirement name used twice', ['duplicate-requirement'], '### Requirement: SKY-1 Sun position', '### Requirement: VIEW-6 Map'],
  ['a text with a lower-case shall', ['requirement-modal'], 'elevation SHALL be within', 'elevation shall be within'],
  ['a text with SHOULD only', ['requirement-modal'], 'elevation SHALL be within', 'elevation SHOULD be within'],
  ['a text with MUSTARD only', ['requirement-modal'], 'elevation SHALL be within', 'elevation MUSTARD be within'],
  ['a text of 501 characters', ['requirement-length'], 'The first entry of `Settings` MUST be `Offline maps`.', `MUST ${'x'.repeat(246)}\n   ${'°'.repeat(249)}  `.trimEnd()],
  ['no requirement text', ['requirement-text'], '\nThe first entry of `Settings` MUST be `Offline maps`.', ''],
  ['a blank line between heading and text', ['requirement-text'], '\nThe first entry of `Settings` MUST be `Offline maps`.', '\n\nThe first entry of `Settings` MUST be `Offline maps`.'],
  ['a list in the text', ['requirement-text'], 'The first entry of `Settings` MUST be `Offline maps`.', '- The first entry of `Settings` MUST be `Offline maps`.'],
  ['a bold label in the text', ['requirement-text'], 'The first entry of `Settings` MUST be `Offline maps`.', '**Rule:** The first entry of `Settings` MUST be `Offline maps`.'],
  ['a table in the text', ['requirement-text'], 'The first entry of `Settings` MUST be `Offline maps`.', 'It MUST hold:\n| a | b |'],
  ['a step without a scenario heading', ['requirement-text'], 'The first entry of `Settings` MUST be `Offline maps`.', 'It MUST.\n- GIVEN the app is launched'],
  ['a contradictory scope', ['scope'], 'The website MUST have no `Offline maps` page.', 'Apps: the website MUST have no `Offline maps` page.'],
  // 2.3 scenarios
  ['a scenario heading without a name', ['scenario-heading'], '#### Scenario: The Offline maps entry opens its page', '#### Scenario:'],
  ['a scenario name with a final period', ['scenario-heading'], '#### Scenario: The Offline maps entry opens its page', '#### Scenario: The Offline maps entry opens its page.'],
  ['a scenario name used twice', ['duplicate-scenario'], '#### Scenario: The Offline maps entry opens its page', '#### Scenario: The sun position at Interlaken at noon on 21 December'],
  ['no tag line', ['tag-line'], `${TAGS_ALL_FIRST}\n`, '#### Scenario: A double tap zooms in by one level about the tapped point\n'],
  ['tags in another order', ['tag-line'], TAGS_ALL_FIRST, TAGS_ALL_FIRST.replace('@android @ios @web', '@ios @android @web')],
  ['another tag', ['tag-line'], TAGS_ALL_FIRST, `${TAGS_ALL_FIRST} @slow`],
  ['a tag the generator adds, written by hand', ['tag-line'], TAGS_ALL_FIRST, `${TAGS_ALL_FIRST} @VIEW-6`],
  ['tags with two spaces between', ['tag-line'], TAGS_ALL_FIRST, TAGS_ALL_FIRST.replace('@android @ios', '@android  @ios')],
  ['tags with commas', ['tag-line'], TAGS_ALL_FIRST, TAGS_ALL_FIRST.replace('@android @ios @web', '@android, @ios, @web')],
  ['a tag twice', ['tag-line'], TAGS_ALL_FIRST, TAGS_ALL_FIRST.replace('@android @ios @web', '@android @android @web')],
  ['a second tag line', ['tag-line'], ZOOM_13, `@web\n${ZOOM_13}`],
  ['a keyword in lower case', ['step-keyword'], LAUNCH_12, LAUNCH_12.replace('GIVEN', 'Given')],
  ['a `BUT` step', ['step-keyword'], ZOOM_13, `${ZOOM_13}\n- BUT the map is north-up and flat`],
  ['a step with `*` as its bullet', ['keyword-order', 'step-keyword'], ZOOM_13, ZOOM_13.replace('- THEN', '* THEN')],
  ['an indented step', ['keyword-order', 'step-keyword'], ZOOM_13, `  ${ZOOM_13}`],
  ['a first step that is a THEN', ['keyword-order'], LAUNCH_12, LAUNCH_12.replace('GIVEN', 'THEN')],
  ['a first step that is an AND', ['keyword-order'], LAUNCH_12, LAUNCH_12.replace('GIVEN', 'AND')],
  ['no THEN', ['keyword-order'], `${ZOOM_13}\n- AND the map centre`, `${ZOOM_13.replace('THEN', 'AND')}\n- AND the map centre`],
  ['a GIVEN after a WHEN', ['keyword-order'], ZOOM_13, ZOOM_13.replace('THEN', 'GIVEN').concat('\n- THEN the map is north-up and flat')],
  ['two spaces after the keyword', ['step-line', 'step-unknown'], ZOOM_13, ZOOM_13.replace('THEN ', 'THEN  ')],
  ['a keyword without a text', ['step-keyword'], ZOOM_13, `${ZOOM_13}\n- AND`],
  ['a comment line in a scenario', ['step-line'], ZOOM_13, `// the zoom\n${ZOOM_13}`],
  ['a step text over two lines', ['step-line', 'step-unknown'], ZOOM_13, '- THEN the map zoom\n  is 13 (±0.01)'],
  ['a blank line inside a scenario', ['blank-lines'], ZOOM_13, `\n${ZOOM_13}`],
  ['no blank line after a scenario', ['blank-lines'], '- THEN `#offline-page` is shown\n\n', '- THEN `#offline-page` is shown\n'],
  ['two blank lines after a scenario', ['blank-lines'], '- THEN `#offline-page` is shown\n\n', '- THEN `#offline-page` is shown\n\n\n'],
  ['two blank lines before a scenario', ['blank-lines'], 'MUST be `Offline maps`.\n\n', 'MUST be `Offline maps`.\n\n\n'],
  // data tables
  ['a data table indented by four spaces', ['data-table'], '  | setting | value    |\n  | Details | expanded |', '    | setting | value    |\n    | Details | expanded |'],
  ['a data table with a separator row', ['data-table'], '  | setting | value    |\n', '  | setting | value    |\n  | --- | --- |\n'],
  ['a data table row with another width', ['data-table'], '  | Details | expanded |', '  | Details | expanded | x |'],
  ['a data table line that does not end with `|`', ['data-table'], '  | Details | expanded |', '  | Details | expanded'],
  ['a column that the step does not name', ['data-table'], '  | setting | value    |', '  | setting | wert     |'],
  ['a missing column', ['data-table'], '  | setting | value    |\n  | Details | expanded |', '  | setting |\n  | Details |'],
  ['a column named twice', ['data-table'], '  | setting | value    |\n  | Details | expanded |', '  | setting | value | value |\n  | Details | expanded | x |'],
  ['a table step without its table', ['data-table'], '  | setting | value    |\n  | Details | expanded |\n', ''],
  ['a table below a step that takes none', ['data-table'], '- AND the app is launched\n- THEN `#details-altitude`', '- AND the app is launched\n  | a |\n- THEN `#details-altitude`'],
  ['a backslash in a cell', ['data-table'], '  | Details | expanded |', '  | Details | exp\\nded |'],
  // step texts
  ['a step that matches no pattern', ['step-unknown'], ZOOM_13, '- THEN the map looks nice'],
  ['a pattern with text after it', ['step-unknown'], '- AND the app is launched\n- THEN `#details-altitude`', '- AND the app is launched now\n- THEN `#details-altitude`'],
  ['a pattern with a comment after it', ['step-parameter'], ZOOM_13, `${ZOOM_13.slice(0, -9)} # within the default`],
  ['a pattern with text before it', ['step-unknown'], ZOOM_13, '- THEN finally the map zoom is 13'],
  ['two patterns in one step', ['step-parameter'], ZOOM_13, '- THEN the map zoom is 13 and the map is north-up and flat'],
  ['a pattern in another letter case', ['step-unknown'], ZOOM_13, '- THEN The map zoom is 13'],
  ['an alternative that the pattern does not offer', ['step-parameter'], '- THEN the compact layout is shown', '- THEN the narrow layout is shown'],
  ['an optional part written twice', ['step-parameter'], ZOOM_13, '- THEN the map zoom is 13 (±0.01) (±0.01)'],
  // parameters
  ['{position}: a latitude over 90°', ['step-parameter'], LAUNCH_12, LAUNCH_12.replace('46.6863° N', '96.6863° N')],
  ['{position}: no space before the hemisphere', ['step-parameter'], LAUNCH_12, LAUNCH_12.replace('46.6863° N', '46.6863°N')],
  ['{position}: a place that 3.7 does not name', ['step-parameter'], LAUNCH_12, LAUNCH_12.replace('46.6863° N, 7.8632° E', 'Bern')],
  ['{position}: a named place in backticks', ['step-parameter'], LAUNCH_12, LAUNCH_12.replace('46.6863° N, 7.8632° E', '`Interlaken`')],
  ['{zoom}: a comma as the decimal separator', ['step-parameter'], ZOOM_13, '- THEN the map zoom is 13,5'],
  ['{n}: an exponent', ['step-parameter'], DOUBLE_TAP, DOUBLE_TAP.replace('100 pt', '1e2 pt')],
  ['{tolerance}: without parentheses', ['step-parameter'], ZOOM_13, '- THEN the map zoom is 13 ±0.01'],
  ['{tolerance}: +- for ±', ['step-parameter'], ZOOM_13, '- THEN the map zoom is 13 (+-0.01)'],
  ['{tolerance}: not in the unit of the value', ['step-parameter'], ZOOM_13, '- THEN the map zoom is 13 (±0.01°)'],
  ['{tolerance}: a unit that 3.2 does not list', ['step-parameter'], ZOOM_13, '- THEN `#map` is 400 × 850 pt (±1 px)'],
  ['{datetime}: a month 13', ['step-parameter'], LAUNCH_12, '- GIVEN the current time is 2025-13-01 12:00\n- AND the app is launched'],
  ['{datetime}: 30 February', ['step-parameter'], LAUNCH_12, '- GIVEN the current time is 2025-02-30 12:00\n- AND the app is launched'],
  ['{time}: 24:00', ['step-parameter'], ZOOM_13, '- THEN the time under the needle is 24:00'],
  ['{time}: one digit for the hour', ['step-parameter'], ZOOM_13, '- THEN the time under the needle is 8:05'],
  ['{time}: an offset with a minus sign U+2212', ['step-parameter'], ZOOM_13, '- THEN the time under the needle is 08:05 UTC−5'],
  ['{clock}: with seconds', ['step-parameter'], ZOOM_13, '- THEN the clock dialog is open at 08:05:00'],
  ['{duration}: no space before the unit', ['step-parameter'], DOUBLE_TAP, '- WHEN 5s pass'],
  ['{duration}: a unit that 3.2 does not list', ['step-parameter'], DOUBLE_TAP, '- WHEN 5 seconds pass'],
  ['{angle}: a space before °', ['step-parameter'], ZOOM_13, '- THEN the sun line points to the azimuth 30 °'],
  ['{zone}: no IANA id', ['step-parameter'], LAUNCH_12, "- GIVEN the device's time zone is `Europe/Interlaken`\n- AND the app is launched"],
  ['{zone}: without backticks', ['step-parameter'], LAUNCH_12, "- GIVEN the device's time zone is Europe/Zurich\n- AND the app is launched"],
  ['{server}: another host', ['step-parameter'], ZOOM_13, '- THEN the held requests to `example.org` are answered'],
  ['{key}: a column outside the zoom', ['step-parameter'], LAUNCH_12, '- GIVEN the map tile `12/5000/1` changes on the server\n- AND the app is launched'],
  ['{key}: without backticks', ['step-parameter'], LAUNCH_12, '- GIVEN the map tile 12/2137/1445 changes on the server\n- AND the app is launched'],
  ['{zooms}: a fraction', ['step-parameter'], LAUNCH_12, '- GIVEN every map tile of zoom 12.5 is not answered\n- AND the app is launched'],
  ['{zooms}: a range written with a dash', ['step-parameter'], LAUNCH_12, '- GIVEN every map tile of zoom 10–14 is not answered\n- AND the app is launched'],
  ['{sets}: a set that SETS.md does not define', ['step-parameter'], '`T-ELE`', '`T-NONE`'],
  ['{colour}: lower-case digits', ['step-parameter'], ZOOM_13, '- THEN the pixel at the crosshair is #89a2c0'],
  ['{colour}: three digits', ['step-parameter'], ZOOM_13, '- THEN the pixel at the crosshair is #FFF'],
  ['{count}: a fraction', ['step-parameter'], ZOOM_13, '- THEN exactly 1.5 search requests have been sent'],
  ['{count}: a bare number', ['step-parameter'], ZOOM_13, '- THEN 2 search requests have been sent'],
  ['{state}: a value that 3.3 does not list', ['step-parameter'], ZOOM_13, '- THEN the state badge is sunny'],
  ['{state}: a value in backticks', ['step-parameter'], ZOOM_13, '- THEN the state badge is `sun`'],
  ['{text}: without backticks', ['step-parameter'], DOUBLE_TAP, '- WHEN the user types eig'],
  ['{text}: in quotation marks', ['step-parameter'], DOUBLE_TAP, '- WHEN the user types "eig"'],
  ['{text-list}: joined by `or`', ['step-parameter'], ZOOM_13, '- THEN `#time-tape` offers the accessibility actions `Earlier` or `Later`'],
  ['{point}: a form that 3.5 does not list', ['step-parameter'], DOUBLE_TAP, '- WHEN the user double-taps the map at the top left corner'],
  ['{requests}: a form that 3.6 does not list', ['step-parameter'], LAUNCH_12, '- GIVEN every tile is not answered\n- AND the app is launched'],
  ['{insets}: a side twice', ['step-parameter'], SITE_STEPS, `- GIVEN the window is 400 × 850 pt with the insets T 24 pt and T 10 pt\n- AND the app is launched`],
  ['{region-state}: 100 %', ['step-parameter'], OFFLINE_TAGS.concat('\n- GIVEN the app is launched'), OFFLINE_TAGS.concat('\n- GIVEN the device has stored the offline region of Interlaken at map zoom 17, incomplete at 100 %\n- AND the app is launched')],
  ['step 211: Android 9', ['step-parameter'], 'the device runs Android 10', 'the device runs Android 9'],
  ['step 211: a fraction', ['step-parameter'], 'the device runs Android 10', 'the device runs Android 10.5'],
  ['step 17: a fraction of a KiB', ['step-parameter'], LAUNCH_12, `- GIVEN every map tile is answered with files of 1.5 KiB\n${LAUNCH_12.replace('GIVEN', 'AND')}`],
  ['step 44: a window without a width', ['step-parameter'], 'the window is 360 × 640 pt', 'the window is 0 × 640 pt'],
  ['step 216: a browser that the step does not name', ['step-parameter'], '`WebKit`', '`Safari`'],
  ['step 86: a key that the step does not name', ['step-parameter'], DOUBLE_TAP, '- WHEN the user presses `PageDown`'],
  // test ids
  ['a test id that section 10 does not list', ['test-id'], '`#details-altitude` shows', '`#details-height` shows'],
  ['a test id with its `<n>` left in', ['test-id'], '- THEN `#offline-page` is shown', '- THEN `#region-<n>-status` is shown'],
  ['a test id with the position 0', ['test-id'], '- THEN `#offline-page` is shown', '- THEN `#region-0-status` is shown'],
  ['a test id in upper case', ['test-id'], '- THEN `#offline-page` is shown', '- THEN `#Offline-Page` is shown'],
  // platforms (2.4)
  ['a step that is not available on a tagged platform', ['step-platform'], `${SITE_STEPS}`, `${SITE_STEPS}\n- AND the device is online through mobile data`],
  ['an enumeration value that is not available on a tagged platform', ['step-platform'], OFFLINE_TAGS.concat('\n- GIVEN the app is launched'), OFFLINE_TAGS.concat('\n- GIVEN the app is launched\n- AND the user allows access once in the location permission dialog')],
  ['insets on an app', ['step-platform'], `${LAUNCH_12}`, `- GIVEN the window is 400 × 850 pt with the insets T 24 pt\n${LAUNCH_12.replace('GIVEN', 'AND')}`],
  ['REG: a scenario tagged @web', ['tag-scope'], OFFLINE_TAGS, `${OFFLINE_TAGS} @web`],
  ['SITE: a scenario tagged @android', ['tag-scope'], `${SITE_TAGS}\n${SITE_STEPS}`, `${SITE_TAGS.replace('@web', '@android @web')}\n- GIVEN the app is launched`],
  ['ANDROID: a scenario tagged @ios', ['tag-scope'], '### Requirement: REG-2 Offline maps page', '### Requirement: ANDROID-3 Platform behaviour'],
  ['APPLE: a scenario tagged @android', ['tag-scope'], '### Requirement: REG-2 Offline maps page', '### Requirement: APPLE-3 Platform behaviour'],
  ['a text that starts with `Apps:`, a scenario tagged @web', ['tag-scope'], 'A double tap MUST zoom', 'Apps: a double tap MUST zoom'],
  ['a text that starts with `Web:`, a scenario tagged @android', ['tag-scope'], 'A double tap MUST zoom', 'Web: a double tap MUST zoom'],
  ['a text that starts with `Android:`, a scenario tagged @ios', ['tag-scope'], 'The first entry of `Settings` MUST', 'Android: the first entry of `Settings` MUST'],
  ['a text that starts with `iOS:`, a scenario tagged @android', ['tag-scope'], 'The first entry of `Settings` MUST', 'iOS: the first entry of `Settings` MUST'],
  // case scenarios (2.5)
  ['a case scenario with a fourth step', ['case-scenario'], '- THEN the result of the case is as expected', '- THEN the result of the case is as expected\n- AND the map is north-up and flat'],
  ['a case scenario without `the case runs`', ['case-scenario'], '- WHEN the case runs\n', ''],
  ['a case scenario with another keyword', ['case-scenario'], '- WHEN the case runs', '- AND the case runs'],
  ['a case scenario that names two cases', ['case-scenario'], '- GIVEN the case `ref-1`', '- GIVEN the case `ref-1`\n- AND the case `ref-2`'],
  ['a case that does not exist', ['case-unknown'], '`ref-1`', '`ref-999`'],
  ['a case named by its path', ['case-unknown'], '`ref-1`', '`spec/cases/ref-1`'],
  // device tags (2.7)
  ['two Android versions in one scenario', ['device-tag'], '- GIVEN the device runs Android 10', '- GIVEN the device runs Android 10\n- AND the device runs Android 14'],
  ['two windows before the first launch', ['device-tag'], '- AND the window is 360 × 640 pt', '- AND the window is 360 × 640 pt\n- AND the window is 820 × 1180 pt'],
  ['the Android version named after the launch', ['device-tag'], '- GIVEN the device runs Android 10\n- AND the window is 360 × 640 pt\n- AND the app is launched', '- GIVEN the window is 360 × 640 pt\n- AND the app is launched\n- AND the device runs Android 10'],
  ['the browser named after the launch', ['device-tag'], SITE_STEPS, '- GIVEN the app is launched\n- AND the browser is `WebKit`'],
  // journeys (2.3) and the steps that need the emulator (4.8)
  ['a journey named in another letter case', ['journey', 'scenario-heading'], '#### Scenario: Journey: A narrow', '#### Scenario: journey: A narrow'],
  ['a journey with a space before its colon', ['journey', 'scenario-heading'], '#### Scenario: Journey: A narrow', '#### Scenario: Journey : A narrow'],
  ['a journey for the website', ['journey'], '#### Scenario: The details are expanded when they are stored so', '#### Scenario: Journey: The details are expanded'],
  ["a journey in a requirement with the website in its scope", ['journey'], 'Android: the map MUST be shown in a narrow window.', 'The map MUST be shown in a narrow window.'],
  ['a journey that is a case scenario', ['journey'], '#### Scenario: The sun position at Interlaken', '#### Scenario: Journey: The sun position at Interlaken'],
  ['a journey with a step of 6.16', ['journey'], '#### Scenario: The altitude is ready', '#### Scenario: Journey: The altitude is ready'],
  ['a step that needs the emulator outside a journey', ['journey'], '#### Scenario: Journey: A narrow', '#### Scenario: A narrow'],
  // manual checks keep the format (2.6)
  ['a manual check without a tag line', ['tag-line'], '#### Scenario: Manual check: the Offline maps page opens within 100 ms\n@android\n', '#### Scenario: Manual check: the Offline maps page opens within 100 ms\n'],
  ['a manual check with a keyword in lower case', ['step-keyword'], '- GIVEN the reference phone of BUDGET-1', '- Given the reference phone of BUDGET-1'],
  ['a manual check without a THEN', ['keyword-order'], '- THEN the page is shown within 100 ms', '- AND the page is shown within 100 ms'],
  ['a manual check with free text below its steps', ['step-line'], '- THEN the page is shown within 100 ms', '- THEN the page is shown within 100 ms\nNote the time.'],
  ['a manual check tagged outside its requirement\'s scope', ['tag-scope'], 'opens within 100 ms\n@android', 'opens within 100 ms\n@android @web'],
  ['`Manual Check:` in another letter case', ['scenario-heading', 'step-unknown'], '#### Scenario: Manual check: the', '#### Scenario: Manual Check: the'],
];

test('the valid fixture has no finding', () => {
  assert.deepEqual(lint(VALID).findings, []);
});

test('the fixture reads as 6 requirements and 8 scenarios of the three kinds', () => {
  const spec = lint(VALID);
  assert.equal(spec.requirements.length, 6);
  assert.deepEqual(spec.scenarios.map((s) => s.kind), ['behaviour', 'behaviour', 'behaviour', 'case', 'behaviour', 'behaviour', 'manual', 'behaviour']);
  assert.deepEqual(spec.scenarios[0].steps.map((s) => s.match.number), [52, 67, 142, 141]);
  assert.deepEqual(spec.scenarios[6].steps.map((s) => s.match), [null, null, null]);
});

for (const [name, expected, from, to] of FAILURES) {
  test(`fails: ${name}`, () => {
    const text = replaceOnce(VALID, from, to);
    const spec = lint(text);
    const got = [...new Set(spec.findings.map((f) => f.code))].sort();
    assert.deepEqual(got, [...expected].sort(), spec.findings.map((f) => `${f.line}: [${f.code}] ${f.message}`).join('\n'));
    for (const f of spec.findings) {
      assert.ok(Number.isInteger(f.line) && f.line >= 1, 'a finding names its line');
      assert.ok(f.message.length > 10, 'a finding gives its reason');
    }
  });
}

test('a finding names file, line, requirement, scenario and reason', () => {
  const spec = lint(replaceOnce(VALID, ZOOM_13, '- THEN the map looks nice'));
  assert.equal(spec.findings.length, 1);
  const f = spec.findings[0];
  assert.equal(f.file, 'spec.md');
  assert.equal(f.line, 17);
  assert.equal(f.requirement, 'VIEW-6 Map');
  assert.equal(f.scenario, 'A double tap zooms in by one level about the tapped point');
  assert.match(f.message, /matches no pattern of section 6/);
});

test('a requirement text of exactly 500 characters passes, counted as 2.2 says', () => {
  // two lines, each trimmed, joined by one line break: 250 + 1 + 249; `°`, `…` and `–` count one each
  const text = replaceOnce(VALID, 'The first entry of `Settings` MUST be `Offline maps`.', `MUST ${'x'.repeat(245)}\n   ${'°…–'.repeat(83)}`);
  assert.deepEqual(codes(text), []);
});

test('a requirement text may hold single blank lines, which are not counted', () => {
  const spec = lint(replaceOnce(VALID, 'A double tap MUST zoom in by one level about the tapped point.\n', 'A double tap MUST zoom in by one level about the tapped point.\n\n'));
  assert.deepEqual(spec.findings, []);
  assert.equal(spec.requirements[0].text, 'A double tap MUST zoom in by one level about the tapped point.\nRotation and tilt gestures MUST NOT do anything.');
});

test('the last scenario may be followed by one blank line, not by two', () => {
  assert.deepEqual(codes(`${VALID}\n`), []);
  assert.deepEqual(codes(`${VALID}\n\n`), ['blank-lines']);
  assert.deepEqual(codes(VALID.trimEnd()), ['file-shape']);
});

test('`MUST NOT` counts as MUST', () => {
  assert.deepEqual(codes(replaceOnce(VALID, 'elevation SHALL be within', 'elevation MUST NOT be outside')), []);
});

test('a header row alone is a data table (step 18)', () => {
  const text = replaceOnce(VALID, LAUNCH_12, `- GIVEN every search is answered with these places:\n  | osm | lat | lon | name |\n${LAUNCH_12.replace('GIVEN', 'AND')}`);
  assert.deepEqual(codes(text), []);
});

test('`\\|` writes a `|` inside a cell', () => {
  const spec = lint(replaceOnce(VALID, '| Details | expanded |', '| Details | exp\\|ded |'));
  assert.deepEqual(spec.findings, []);
  assert.deepEqual(spec.scenarios[1].steps[0].table[1].cells, ['Details', 'exp|ded']);
});

test('a manual check may use plain English, and a pattern where one fits', () => {
  const text = replaceOnce(VALID, '- GIVEN the reference phone of BUDGET-1', '- GIVEN the reference phone of BUDGET-1\n- AND the app is launched');
  const spec = lint(text);
  assert.deepEqual(spec.findings, []);
  assert.deepEqual(spec.scenarios[6].steps.map((s) => (s.match ? s.match.number : null)), [null, 51, null, null]);
});

test('a manual check is exempt from the platforms of its steps', () => {
  // step 39 is available on iOS only; a person can still read the free storage on Android
  const text = replaceOnce(VALID, '- GIVEN the reference phone of BUDGET-1', '- GIVEN the device has 400 MiB of free storage');
  assert.deepEqual(codes(text), []);
});

test('a scenario may carry fewer tags than its requirement\'s scope', () => {
  assert.deepEqual(codes(replaceOnce(VALID, '#### Scenario: The Offline maps entry opens its page\n@android @ios', '#### Scenario: The Offline maps entry opens its page\n@ios')), []);
});

test('a delta spec of an OpenSpec change has the same format below its section heading', () => {
  const body = VALID.slice(VALID.indexOf('### Requirement: SKY-1'), VALID.indexOf('### Requirement: BUDGET-4'));
  const delta = `## ADDED Requirements\n\n${body}## MODIFIED Requirements\n\n${body.replace('SKY-1 Sun position', 'SKY-1 Sun position – again').replace('The sun position at', 'Again the sun position at')}`.trimEnd().concat('\n');
  const spec = lint(delta, null);
  assert.deepEqual(spec.findings, []);
  assert.equal(spec.delta, true);
  assert.equal(spec.scenarios.length, 2);
  assert.deepEqual(codes(delta.replace('@android @ios @web', '@web @ios'), null), ['tag-line']);
});

test('lint.mjs: exit code 0 with no finding, 1 with findings, 2 when it cannot run', () => {
  const good = makeRoot({ specs: { fixture: VALID } });
  let r = runTool('lint.mjs', ['--root', good]);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /1 file, 8 scenarios, no finding/);

  const bad = makeRoot({ specs: { fixture: replaceOnce(VALID, ZOOM_13, '- THEN the map looks nice'), empty: null } });
  r = runTool('lint.mjs', ['--root', bad]);
  assert.equal(r.status, 1);
  assert.match(r.stdout, /^openspec\/specs\/fixture\/spec\.md:17: \[step-unknown\] requirement "VIEW-6 Map", scenario "A double tap zooms in by one level about the tapped point": /m);

  // one file given by its path
  r = runTool('lint.mjs', ['--root', bad, path.join(good, 'openspec', 'specs', 'fixture', 'spec.md')]);
  assert.equal(r.status, 0, r.stdout + r.stderr);

  r = runTool('lint.mjs', ['--nonsense']);
  assert.equal(r.status, 2);
  const broken = makeRoot({ specs: { fixture: VALID }, steps: 'not the vocabulary' });
  r = runTool('lint.mjs', ['--root', broken]);
  assert.equal(r.status, 2);
  assert.match(r.stderr, /cannot be read as the step vocabulary/);
});

test('a capability folder without spec.md is a finding', () => {
  const root = makeRoot({ specs: { fixture: VALID } });
  const r1 = runTool('lint.mjs', ['--root', root]);
  assert.equal(r1.status, 0);
  const root2 = makeRoot({ specs: { fixture: VALID, hollow: null } });
  const r2 = runTool('lint.mjs', ['--root', root2]);
  assert.equal(r2.status, 1);
  assert.match(r2.stdout, /hollow.*holds no spec\.md/);
});

test('the lint of 1500 scenarios takes under 5 s', () => {
  const block = VALID.slice(VALID.indexOf('### Requirement: VIEW-6 Map'), VALID.indexOf('### Requirement: SKY-1'));
  const head = VALID.slice(0, VALID.indexOf('### Requirement: VIEW-6 Map'));
  const specs = {};
  for (let f = 0; f < 10; f++) {
    let text = head;
    for (let k = 0; k < 50; k++) text += block.replace(/^(#### Scenario|### Requirement): (.+)/gm, `$1: $2 ${k}`).replace(/zoom 12/g, `zoom ${5 + (k % 12)}.${f}${k}`);
    specs[`cap${f}`] = text.trimEnd().replace('# fixture Specification', `# cap${f} Specification`).concat('\n');
  }
  const root = makeRoot({ specs });
  const started = process.hrtime.bigint();
  const r = runTool('lint.mjs', ['--root', root]);
  const seconds = Number(process.hrtime.bigint() - started) / 1e9;
  assert.equal(r.status, 0, r.stdout.slice(0, 2000) + r.stderr);
  assert.match(r.stdout, /10 files, 1500 scenarios, no finding/);
  assert.ok(seconds < 5, `took ${seconds.toFixed(2)} s`);
});
