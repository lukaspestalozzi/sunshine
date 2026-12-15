// The test report of QA-3: its format, the validating reader and the merge of partial reports.
// Trust-critical (QA-8). The format is described for people in docs/test-report.md; this file is
// what decides.
//
// A report is one JSON file per platform run. Each platform's own test code writes it; nothing
// here writes one except the merge, which only joins what the parts hold.

export const FORMAT = 1;
export const PLATFORMS = ['android', 'ios', 'web'];

/**
 * Every result a report can state. Only `passed` and `failed` are results of a test that ran as
 * written (QA-3); the others exist so that a writer has a word for what its framework did, and
 * the report check fails on each of them.
 */
export const RESULTS = ['passed', 'failed', 'skipped', 'pending', 'expected-to-fail', 'retried'];
/** The results of a test that ran as written. */
export const RAN_AS_WRITTEN = ['passed', 'failed'];

const TOP_KEYS = ['format', 'platform', 'commit', 'parts', 'scenarios', 'cases'];
const SCENARIO_KEYS = ['capability', 'name', 'result', 'durationMs', 'failedStep', 'message', 'artifacts'];
const FAILED_STEP_KEYS = ['index', 'text', 'message'];
const CASE_KEYS = ['name', 'result', 'durationMs', 'values', 'message'];
const VALUE_KEYS = ['field', 'expected', 'actual', 'tolerance'];

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isText = (v) => typeof v === 'string' && v.trim() !== '' && v === v.trim();
const isDuration = (v) => typeof v === 'number' && Number.isFinite(v) && v >= 0;
const show = (v) => {
  const s = JSON.stringify(v);
  return s === undefined ? String(v) : s.length > 80 ? `${s.slice(0, 77)}…` : s;
};

/** The key that identifies a scenario: its capability and its name (STEPS.md 2.3). */
export function scenarioKey(s) {
  return `${s.capability}\u0000${s.name}`;
}

/** How a scenario is named in every message: `<capability>: <name>`. */
export function scenarioLabel(s) {
  return `${s.capability}: ${s.name}`;
}

function unknownKeys(value, allowed, where, problems) {
  for (const k of Object.keys(value)) {
    if (!allowed.includes(k)) problems.push(`${where}: unknown field ${show(k)}`);
  }
}

function validateScenario(s, where, problems) {
  if (!isObject(s)) {
    problems.push(`${where}: not an object`);
    return null;
  }
  unknownKeys(s, SCENARIO_KEYS, where, problems);
  let usable = true;
  for (const k of ['capability', 'name']) {
    if (!isText(s[k])) {
      problems.push(`${where}: ${k} must be a text without white space around it, found ${show(s[k])}`);
      usable = false;
    }
  }
  const at = usable ? `scenario ${show(scenarioLabel(s))}` : where;
  if (!RESULTS.includes(s.result)) problems.push(`${at}: unknown result ${show(s.result)}; a result is one of ${RESULTS.join(', ')}`);
  if (!isDuration(s.durationMs)) problems.push(`${at}: durationMs must be a number of milliseconds, 0 or more, found ${show(s.durationMs)}`);
  if (s.failedStep !== undefined) {
    const f = s.failedStep;
    if (!isObject(f)) problems.push(`${at}: failedStep is not an object`);
    else {
      unknownKeys(f, FAILED_STEP_KEYS, `${at}: failedStep`, problems);
      if (!Number.isInteger(f.index) || f.index < 1) problems.push(`${at}: failedStep.index must be the step's position in the scenario, from 1, found ${show(f.index)}`);
      if (!isText(f.text)) problems.push(`${at}: failedStep.text must be the step's text, found ${show(f.text)}`);
      if (typeof f.message !== 'string' || f.message.trim() === '') problems.push(`${at}: failedStep.message must say why the step failed, found ${show(f.message)}`);
    }
    if (s.result !== 'failed' && s.result !== 'retried' && RESULTS.includes(s.result)) problems.push(`${at}: a failedStep with the result ${s.result}; only a failed or retried scenario has one`);
  } else if (s.result === 'failed') {
    problems.push(`${at}: a failed scenario must name its failing step in failedStep (DX-5)`);
  }
  if (s.message !== undefined && typeof s.message !== 'string') problems.push(`${at}: message must be a text, found ${show(s.message)}`);
  if (s.artifacts !== undefined && !(Array.isArray(s.artifacts) && s.artifacts.every(isText))) problems.push(`${at}: artifacts must be a list of paths, found ${show(s.artifacts)}`);
  return usable ? scenarioKey(s) : null;
}

function validateCase(c, where, problems) {
  if (!isObject(c)) {
    problems.push(`${where}: not an object`);
    return null;
  }
  unknownKeys(c, CASE_KEYS, where, problems);
  const usable = isText(c.name);
  if (!usable) problems.push(`${where}: name must be a text without white space around it, found ${show(c.name)}`);
  const at = usable ? `case ${show(c.name)}` : where;
  if (!RESULTS.includes(c.result)) problems.push(`${at}: unknown result ${show(c.result)}; a result is one of ${RESULTS.join(', ')}`);
  if (c.durationMs !== undefined && !isDuration(c.durationMs)) problems.push(`${at}: durationMs must be a number of milliseconds, 0 or more, found ${show(c.durationMs)}`);
  if (c.message !== undefined && typeof c.message !== 'string') problems.push(`${at}: message must be a text, found ${show(c.message)}`);
  let values = 0;
  if (c.values !== undefined) {
    if (!Array.isArray(c.values)) problems.push(`${at}: values is not a list`);
    else {
      values = c.values.length;
      c.values.forEach((v, k) => {
        const w = `${at}: values[${k}]`;
        if (!isObject(v)) {
          problems.push(`${w}: not an object`);
          return;
        }
        unknownKeys(v, VALUE_KEYS, w, problems);
        if (!isText(v.field)) problems.push(`${w}: field must name the value, found ${show(v.field)}`);
        for (const k2 of ['expected', 'actual', 'tolerance']) {
          if (v[k2] === undefined) problems.push(`${w}: ${k2} is missing (DX-5: a failing case names the value with its expected value, actual value and tolerance)`);
        }
      });
    }
    if (c.result !== 'failed' && c.result !== 'retried' && RESULTS.includes(c.result)) problems.push(`${at}: values with the result ${c.result}; only a failed or retried case has them`);
  }
  if (c.result === 'failed' && values === 0 && !(typeof c.message === 'string' && c.message.trim() !== '')) {
    problems.push(`${at}: a failed case must name each failing value in values, or say in message why it failed without a comparison (DX-5)`);
  }
  return usable ? c.name : null;
}

/**
 * Validates a parsed report. Returns the list of problems, each one line; empty for a report in
 * the format. Unknown fields, unknown results and an entry reported twice are problems.
 */
export function validateReport(report) {
  const problems = [];
  if (!isObject(report)) return ['the report is not a JSON object'];
  unknownKeys(report, TOP_KEYS, 'report', problems);
  if (report.format !== FORMAT) problems.push(`report: format must be ${FORMAT}, found ${show(report.format)}`);
  if (!PLATFORMS.includes(report.platform)) problems.push(`report: platform must be one of ${PLATFORMS.join(', ')}, found ${show(report.platform)}`);
  if (typeof report.commit !== 'string' || !/^(?:[0-9a-f]{40}|[0-9a-f]{64})$/.test(report.commit)) problems.push(`report: commit must be the full id of the commit that was tested, in lower case, found ${show(report.commit)}`);
  if (!Array.isArray(report.parts) || report.parts.length === 0) problems.push('report: parts must name at least one part');
  else {
    const seen = new Set();
    for (const p of report.parts) {
      if (typeof p !== 'string' || !/^[a-z0-9][a-z0-9._-]*$/.test(p)) problems.push(`report: a part's name is lower-case letters, digits, ".", "_" and "-", found ${show(p)}`);
      else if (seen.has(p)) problems.push(`report: the part ${show(p)} is named twice`);
      seen.add(p);
    }
  }
  for (const [list, validate, what] of [['scenarios', validateScenario, 'scenario'], ['cases', validateCase, 'case']]) {
    if (!Array.isArray(report[list])) {
      problems.push(`report: ${list} must be a list`);
      continue;
    }
    const seen = new Set();
    report[list].forEach((entry, k) => {
      const key = validate(entry, `${list}[${k}]`, problems);
      if (key === null) return;
      if (seen.has(key)) problems.push(`${what} ${show(what === 'case' ? entry.name : scenarioLabel(entry))}: reported twice in one report`);
      seen.add(key);
    });
  }
  return problems;
}

/**
 * Reads a report from its JSON text. Returns { report, problems }; report is null when the text
 * is not JSON, and must not be used when there are problems.
 */
export function readReport(text) {
  let report;
  try {
    report = JSON.parse(text);
  } catch (e) {
    return { report: null, problems: [`the report is not JSON: ${e.message}`] };
  }
  return { report, problems: validateReport(report) };
}

const byCodeUnit = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

function orderedScenario(s) {
  const out = { capability: s.capability, name: s.name, result: s.result, durationMs: s.durationMs };
  if (s.failedStep !== undefined) out.failedStep = { index: s.failedStep.index, text: s.failedStep.text, message: s.failedStep.message };
  if (s.message !== undefined) out.message = s.message;
  if (s.artifacts !== undefined) out.artifacts = [...s.artifacts];
  return out;
}

function orderedCase(c) {
  const out = { name: c.name, result: c.result };
  if (c.durationMs !== undefined) out.durationMs = c.durationMs;
  if (c.values !== undefined) out.values = c.values.map((v) => ({ field: v.field, expected: v.expected, actual: v.actual, tolerance: v.tolerance }));
  if (c.message !== undefined) out.message = c.message;
  return out;
}

/**
 * Merges partial reports of one platform run (the shards of DX-4, the timing job, the case
 * runner) into the platform's report.
 *
 * inputs: [{ file, report }], each report valid (validateReport). Returns { report, problems };
 * report is null when there are problems. The parts must be of the same platform and commit and
 * carry different part names. An entry that two parts report with the same result is kept once,
 * as the part whose name sorts first holds it; with different results the merge fails. The
 * merged report lists its parts, scenarios and cases sorted, so the same parts give the same
 * bytes in any order.
 */
export function mergeReports(inputs) {
  const problems = [];
  if (inputs.length === 0) return { report: null, problems: ['no partial report to merge'] };
  const first = inputs[0];
  const partOwner = new Map();
  for (const { file, report } of inputs) {
    if (report.platform !== first.report.platform) problems.push(`${file}: the platform is ${report.platform}, but ${first.file} is of ${first.report.platform}`);
    if (report.commit !== first.report.commit) problems.push(`${file}: the commit is ${report.commit}, but ${first.file} is of ${first.report.commit}`);
    for (const p of report.parts) {
      if (partOwner.has(p)) problems.push(`${file}: the part ${show(p)} is also in ${partOwner.get(p)}; each part is merged once`);
      else partOwner.set(p, file);
    }
  }
  // the part whose name sorts first comes first, so that the kept entry does not depend on the
  // order of the arguments
  const ordered = [...inputs].sort((a, b) => byCodeUnit([...a.report.parts].sort(byCodeUnit)[0], [...b.report.parts].sort(byCodeUnit)[0]));
  const join = (list, keyOf, labelOf, what) => {
    const kept = new Map();
    for (const { file, report } of ordered) {
      for (const entry of report[list]) {
        const key = keyOf(entry);
        const before = kept.get(key);
        if (!before) kept.set(key, { entry, file });
        else if (before.entry.result !== entry.result) problems.push(`${what} ${show(labelOf(entry))}: reported twice with different results: ${before.entry.result} in ${before.file}, ${entry.result} in ${file}`);
      }
    }
    return [...kept.values()].map((k) => k.entry);
  };
  const scenarios = join('scenarios', scenarioKey, scenarioLabel, 'scenario');
  const cases = join('cases', (c) => c.name, (c) => c.name, 'case');
  if (problems.length) return { report: null, problems };
  scenarios.sort((a, b) => byCodeUnit(a.capability, b.capability) || byCodeUnit(a.name, b.name));
  cases.sort((a, b) => byCodeUnit(a.name, b.name));
  return {
    report: {
      format: FORMAT,
      platform: first.report.platform,
      commit: first.report.commit,
      parts: [...partOwner.keys()].sort(byCodeUnit),
      scenarios: scenarios.map(orderedScenario),
      cases: cases.map(orderedCase),
    },
    problems,
  };
}

/** The text of a report file: two-space JSON with a final line break. */
export function reportText(report) {
  return `${JSON.stringify(report, null, 2)}\n`;
}
