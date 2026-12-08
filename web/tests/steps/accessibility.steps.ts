// STEPS.md "Steps: accessibility": read from Chromium's accessibility tree (DevTools protocol), the
// tree screen readers read. Roles are the ARIA roles STEPS.md names for the web. Trust-critical
// (PROJ-3).

import { Step } from '../support/fixtures';
import { check, fail } from '../support/helpers';
import { liveRegion, orderInside } from '../support/dom';
import type { World } from '../support/world';

const ROLES: Record<string, string[]> = {
  button: ['button'],
  link: ['link'],
  switch: ['switch'],
  'radio group': ['radiogroup'],
  'radio button': ['radio'],
  adjustable: ['slider'],
  'text field': ['textbox', 'searchbox'],
  heading: ['heading'],
  image: ['img', 'image'],
};

interface AXNode {
  ignored: boolean;
  ignoredReasons?: { name: string }[];
  role?: { value: string };
  name?: { value: string };
  value?: { value: unknown };
  properties?: { name: string; value: { value: unknown } }[];
}

async function axNode(world: World, id: string): Promise<AXNode | null> {
  world.requirePage();
  const cdp = world.cdp!;
  await world.tick();
  const doc = (await cdp.send('DOM.getDocument', { depth: 0 })) as { root: { nodeId: number } };
  const q = (await cdp.send('DOM.querySelector', { nodeId: doc.root.nodeId, selector: `[data-testid="${id}"]` })) as { nodeId: number };
  if (!q.nodeId) fail(`no element "${id}" is present`);
  const ax = (await cdp.send('Accessibility.getPartialAXTree', { nodeId: q.nodeId, fetchRelatives: false })) as { nodes: AXNode[] };
  return ax.nodes[0] ?? null;
}

/** Hidden from screen readers: out of the tree by aria-hidden, inertness or not being rendered. */
function hidden(n: AXNode): boolean {
  const HIDING = ['ariaHiddenElement', 'ariaHiddenSubtree', 'notRendered', 'notVisible', 'inertElement', 'inertSubtree'];
  return n.ignored && (n.ignoredReasons ?? []).some((r) => HIDING.includes(r.name));
}

Step('the accessible name of {string} is {string}', async ({ world }, id: string, name: string) => {
  const n = await axNode(world, id);
  const got = n?.name?.value ?? '';
  check(!!n && !n.ignored && got === name, `the accessible name of "${id}" is ${JSON.stringify(got)}${n?.ignored ? ' (hidden from screen readers)' : ''}, not ${JSON.stringify(name)}`);
});

Step('the accessible role of {string} is {string}', async ({ world }, id: string, role: string) => {
  const allowed = ROLES[role];
  if (!allowed) fail(`unknown accessible role "${role}"`);
  const n = await axNode(world, id);
  const got = n?.role?.value ?? 'none';
  check(!!n && !n.ignored && allowed.includes(got), `the accessible role of "${id}" is "${got}", not ${allowed.join(' or ')}`);
});

Step('the accessible value of {string} is {string}', async ({ world }, id: string, value: string) => {
  // What screen readers read: for a range widget its value text (aria-valuetext, which ARIA says
  // assistive technologies render instead of aria-valuenow) when it has one, else the AX value
  // (aria-valuenow, a text field's content). Chromium's DevTools protocol does not report
  // aria-valuetext (its AX property `valuetext` is empty or the number), so it is read from the
  // element, only for the range roles that support it.
  const n = await axNode(world, id);
  const RANGE = ['slider', 'spinbutton', 'progressbar', 'scrollbar', 'meter'];
  const valueText = RANGE.includes(String(n?.role?.value))
    ? await world.requirePage().evaluate((sid) => document.querySelector(`[data-testid="${sid}"]`)?.getAttribute('aria-valuetext')?.trim() ?? '', id)
    : '';
  const raw = valueText !== '' ? valueText : n?.value?.value;
  const got = raw === undefined ? '' : String(raw);
  check(!!n && !n.ignored && got === value, `the accessible value of "${id}" is ${JSON.stringify(got)}, not ${JSON.stringify(value)}`);
});

Step('{string} offers the accessible action {string}', async ({ world }, id: string, action: string) => {
  // The web has no named accessibility actions (SEAMS.md): `Earlier` and `Later` are the decrement
  // and increment of a focusable slider (TIME-12); `Zoom in` and `Zoom out` are the keys + and -
  // of the focusable map, announced with aria-keyshortcuts (UI-46, WEB-11).
  const n = await axNode(world, id);
  const info = await world.requirePage().evaluate((sid) => {
    const el = document.querySelector(`[data-testid="${sid}"]`) as HTMLElement;
    return { tabIndex: el.tabIndex, keys: (el.getAttribute('aria-keyshortcuts') ?? '').split(/\s+/) };
  }, id);
  check(!!n && !n.ignored, `"${id}" is hidden from screen readers`);
  check(info.tabIndex >= 0, `"${id}" cannot take the keyboard focus`);
  if (action === 'Earlier' || action === 'Later') {
    check(n!.role?.value === 'slider', `"${id}" is not a slider, so it offers no "${action}"`);
  } else if (action === 'Zoom in') {
    check(info.keys.includes('+') || info.keys.includes('Plus'), `"${id}" announces no key + (aria-keyshortcuts) for "Zoom in"`);
  } else if (action === 'Zoom out') {
    check(info.keys.includes('-') || info.keys.includes('Minus'), `"${id}" announces no key - (aria-keyshortcuts) for "Zoom out"`);
  } else fail(`no web binding for the accessible action "${action}"`);
});

Step('{string} is hidden from screen readers', async ({ world }, id: string) => {
  const n = await axNode(world, id);
  check(!n || hidden(n), `"${id}" is read by screen readers (role ${n?.role?.value})`);
});

Step('{string} is announced politely', async ({ world }, id: string) => {
  const live = await world.requirePage().evaluate(liveRegion, id);
  if (live === null) fail(`no element "${id}" is present (a live region must be present before it is announced, SEAMS.md)`);
  check(live === 'polite', `"${id}" is in a live region "${live}", not "polite"`);
});

Step('the screen reader reads the children of {string} in the order {string}', async ({ world }, id: string, order: string) => {
  const ids = order.split(',').map((s) => s.trim());
  const pos = await world.requirePage().evaluate(orderInside, { container: id, ids });
  ids.forEach((c, i) => check(pos[i] >= 0, `"${c}" does not lie inside "${id}"`));
  for (let i = 1; i < ids.length; i++) {
    check(pos[i] > pos[i - 1], `"${ids[i]}" is read before "${ids[i - 1]}"`);
  }
  for (const c of ids) {
    const n = await axNode(world, c);
    check(!!n && !hidden(n), `"${c}" is hidden from screen readers`);
  }
});
