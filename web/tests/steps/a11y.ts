// The accessibility checks (openspec/STEPS.md 6.15): steps 185 to 188, 190 and 193. Package 11.
//
// Roles, names, descriptions and values are read from the DOM by the rules that assistive technology
// follows (harness/a11y.ts: HTML-AAM's implicit roles, AccName 1.2, WAI-ARIA 1.2), in every engine (D5.5).
// They are read from the element that carries the test id, or, where the id sits on a wrapper, from the one
// control inside it that lies inside no other test id.

import { rolesOf } from '../harness/a11y.ts';
import { arg, targetText, textList, withPlaceholders } from '../harness/params.ts';
import { defineStep } from '../harness/registry.ts';

// 185: the accessible name of {target} is {text}
// Compared exactly, after the name's white space is made one space and trimmed (AccName).
defineStep(185, async (world, call) => {
  const target = world.target(arg(call, 'target'));
  const expected = world.written(arg(call, 'text'));
  const name = await world.a11y.name(target);
  if (name !== expected) throw new Error(`the accessible name of ${targetText(target)} is \`${name}\``);
});

// 186: the accessible value of {target} is {text}
// The value announced: `aria-valuetext`, else for a range (slider, spin button, scroll bar, progress bar,
// meter) `aria-valuenow` or the native value, for a text field or combo box the field's value.
defineStep(186, async (world, call) => {
  const target = world.target(arg(call, 'target'));
  const expected = world.written(arg(call, 'text'));
  const value = await world.a11y.value(target);
  if (value === null) throw new Error(`${targetText(target)} has no accessible value`);
  if (value !== expected) throw new Error(`the accessible value of ${targetText(target)} is \`${value}\``);
});

// 187: {target} is announced as {role}
// `{role}` as ARIA roles on the web: a button `button`, a switch `switch`, a slider and an adjustable control
// `slider` (INFO-5, D8 decision 10), a link `link`, a heading `heading`, a text field `textbox` or
// `searchbox`, a group of single choices `radiogroup`.
defineStep(187, async (world, call) => {
  const target = world.target(arg(call, 'target'));
  const written = arg(call, 'role');
  const expected = rolesOf(written);
  const role = await world.a11y.role(target);
  if (role === null || !expected.includes(role)) {
    throw new Error(
      `${targetText(target)} is announced as ${role === null ? 'nothing (it has no role)' : `\`${role}\``}, not as ${written}`,
    );
  }
});

// 188: {target} offers the accessibility actions {text-list}
// D8 decision 10: on the web an accessibility action is a key command of the focused element, named in its
// accessible description. So the element must be focusable by Tab, and its description must name each
// action as a whole phrase (not inside a longer word). The keys themselves are what step 87 presses.
defineStep(188, async (world, call) => {
  const target = world.target(arg(call, 'target'));
  const actions = textList(arg(call, 'text-list')).map((t) => withPlaceholders(t, world));
  const states = await world.a11y.states(target);
  if (!states.focusable)
    throw new Error(`${targetText(target)} cannot take the keyboard focus, so it offers no key commands`);
  const description = await world.a11y.description(target);
  const missing = actions.filter((action) => !namesAction(description, action));
  if (missing.length > 0) {
    throw new Error(
      `the accessible description of ${targetText(target)} names no action ${missing.map((a) => `\`${a}\``).join(', ')}: it is \`${description}\``,
    );
  }
});

/** Whether a description names an action as a whole phrase. */
function namesAction(description: string, action: string): boolean {
  const escaped = action.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(^|[^\\p{L}\\p{N}])${escaped}($|[^\\p{L}\\p{N}])`, 'u').test(description);
}

// 190: {target} is announced politely when it changes
// The element lies in a live region whose politeness is polite (`aria-live="polite"`, or the role `status`
// or `log` without another `aria-live`), the nearest region around it deciding; it is not hidden from
// assistive technology; and it does not hold the keyboard focus, so its changes do not move the focus. The
// element need not be shown: a notice is announced when it appears.
defineStep(190, async (world, call) => {
  const target = world.target(arg(call, 'target'));
  const live = await world.a11y.live(target);
  if (live.politeness !== 'polite') {
    throw new Error(
      live.politeness === null
        ? `${targetText(target)} lies in no live region`
        : `${targetText(target)} lies in the live region ${live.region}, which is ${live.politeness}`,
    );
  }
  if (live.hiddenFromAT) throw new Error(`${targetText(target)} is hidden from assistive technology (aria-hidden)`);
  if (live.holdsFocus) throw new Error(`${targetText(target)} holds the keyboard focus`);
});

// 193: {target} can be reached with the Tab key
// From the start of the page (or of the open modal dialog), Tab is pressed until the focus is on the element
// or inside it, at most 400 times; it fails when the focus comes back to an element it has been on, or leaves
// the page, first. The focus is then put back where it was. The keys are real key presses (`page.keyboard`).
defineStep(193, async (world, call) => {
  const target = world.target(arg(call, 'target'));
  const why = await world.a11y.tabReach(target);
  if (why !== null) throw new Error(`${targetText(target)} cannot be reached with the Tab key: ${why}`);
});
