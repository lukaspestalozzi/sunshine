// STEPS.md "Steps: text fields and links", "Steps: order on a page", "Steps: storage faults and
// browser features", "Steps: debug box" and "Steps: layout". Trust-critical (PROJ-3).

import { Step } from '../support/fixtures';
import { check, click, fail } from '../support/helpers';
import { linkBox } from '../support/dom';
import type { World } from '../support/world';

Step('the placeholder of {string} is {string}', async ({ world }, id: string, text: string) => {
  const e = await world.shownElement(id);
  check(e.fieldValue === '', `the text field "${id}" is not empty: ${JSON.stringify(e.fieldValue)}`);
  check(e.placeholder === text, `the placeholder of "${id}" is ${JSON.stringify(e.placeholder)}, not ${JSON.stringify(text)}`);
});

Step('the text field {string} is empty', async ({ world }, id: string) => {
  const e = await world.element(id);
  if (!e.found) fail(`no element "${id}" is present`);
  check(e.fieldValue !== null, `"${id}" holds no text field`);
  check(e.fieldValue === '', `the text field "${id}" holds ${JSON.stringify(e.fieldValue)}`);
});

Step('the user taps the link {string} in {string}', async ({ world }, text: string, id: string) => {
  await world.shownElement(id);
  const b = await world.requirePage().evaluate(linkBox, { id, text });
  if (!b) fail(`"${id}" holds no link with the text ${JSON.stringify(text)}`);
  await click(world, b.x + b.width / 2, b.y + b.height / 2);
});

Step('{string} lies above {string}', async ({ world }, a: string, b: string) => {
  const ea = await world.element(a);
  const eb = await world.element(b);
  if (!ea.found || !ea.box) fail(`no element "${a}" is present`);
  if (!eb.found || !eb.box) fail(`no element "${b}" is present`);
  // Both boxes are read at the same scroll position, so they compare as in their content.
  check(ea.box.y + ea.box.height <= eb.box.y + 1e-6, `"${a}" ends at y ${ea.box.y + ea.box.height}, below the top of "${b}" at ${eb.box.y}`);
});

Step('the saved places cannot be removed', async ({ world }) => {
  world.state.placesLocked = true;
  await world.pushState();
});

Step('the browser offers no screen wake lock', async ({ world }) => {
  if (world.context) fail('`the browser offers no screen wake lock` arranges the browser before the first launch');
  world.state.wakeLockMissing = true;
});

async function line(world: World, n: number, id: string): Promise<string> {
  const e = await world.shownElement(id);
  const l = e.lines[n - 1];
  if (l === undefined) fail(`"${id}" has ${e.lines.length} lines, no line ${n} (lines ${JSON.stringify(e.lines)})`);
  return l;
}

function patternRe(p: string): RegExp {
  let re = '';
  for (let i = 0; i < p.length; i++) {
    if (p.startsWith('<n>', i)) {
      re += '[0-9]+';
      i += 2;
    } else if (p.startsWith('<d>', i)) {
      re += '-?[0-9]+(?:\\.[0-9]+)?';
      i += 2;
    } else if (p.startsWith('<t>', i)) {
      re += '(?:[0-9]{1,4} ms|(?:[1-9][0-9]+)\\.[0-9] s)';
      i += 2;
    } else re += p[i].replace(/[.*+?^${}()|[\]\\]/, '\\$&');
  }
  return new RegExp(`^${re}$`);
}

Step('line {int} of {string} matches the pattern {string}', async ({ world }, n: number, id: string, p: string) => {
  const l = await line(world, n, id);
  check(patternRe(p).test(l), `line ${n} of "${id}" is ${JSON.stringify(l)}, which does not match ${JSON.stringify(p)}`);
});

Step('the number in line {int} of {string} is {float} within {float}', async ({ world }, n: number, id: string, v: number, tol: number) => {
  const l = await line(world, n, id);
  const m = /-?\d+(?:\.\d+)?/.exec(l);
  check(!!m && Math.abs(Number(m[0]) - v) <= tol + 1e-9, `line ${n} of "${id}" is ${JSON.stringify(l)}: its number is not ${v} within ${tol}`);
});

Step('the agreement check is complete', async ({ world }) => {
  await world.settle(
    600_000,
    async () => !(await world.activity()).agreementCheck,
    'the agreement check is complete',
    true,
  );
});

Step('line {int} of {string} has the form {string}', async ({ world }, n: number, id: string, form: string) => {
  const l = await line(world, n, id);
  const re = new RegExp('^' + [...form].map((c) => (c === '#' ? '[0-9]' : c.replace(/[.*+?^${}()|[\]\\]/, '\\$&'))).join('') + '$');
  check(re.test(l), `line ${n} of "${id}" is ${JSON.stringify(l)}, not of the form ${JSON.stringify(form)}`);
});
