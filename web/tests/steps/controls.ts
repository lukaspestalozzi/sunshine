// The steps of taps, typing, keys and controls (openspec/STEPS.md 6.9): 80 to 82, 84 to 99 and 221.
// Step 79 is a base step (base.ts). The mechanisms are in tests/harness/controls.ts and notes.ts.
// Package 10.
//
// What the rows leave to the definitions, as these read it:
// - A text field is an `<input>`, a `<textarea>` or an element with `contenteditable`; where the test id
//   sits on a wrapper, the one field inside it. Focusing a target is `focus()`, not a tap.
// - A switch is a `role="switch"` element with `aria-checked`, or a checkbox; a slider is an
//   `<input type="range">` or a `role="slider"` element, horizontal, whose value text is its
//   `aria-valuetext` (D8), else its value. Where the test id sits on a wrapper, the one inside it.
// - The dialogs of steps 92 and 93 follow the contract of D8 (decision 8 and the text under its table).
// - Scrolling sets the scroll offset of the scrolling element at once (no smooth scrolling in real time).

import { alternatives, arg, args, clock, date, label, num, optionals, targetText, text } from '../harness/params.ts';
import { defineStep } from '../harness/registry.ts';

/** A drag needs a touch of the emulated touch screen, which only Chromium's CDP gives (D5.5). */
const TOUCH = { engines: ['chromium'] } as const;

/** Whether an element, by its test ids and those around it (the nearest first), is `#map` or inside it. */
const onMap = (ids: readonly string[]): boolean => ids.includes('map');

// 80: the user drags {target} {n} pt {dir}
// One drag from the element's centre, in moves of at most 20 pt, then the finger lifts where it is (the
// last move and the lift are one event apart, so no speed is carried). The centre must lie in the window;
// whatever lies there gets the touch (3.5). σ: the runner adds the settle second.
// Chromium only (a touch by CDP, D5.5); with the mouse after step 47 it is a drag of the mouse.
defineStep(
  80,
  async (world, call) => {
    const n = num(arg(call, 'n'));
    const dir = arg(call, 'dir');
    const dx = dir === 'left' ? -n : dir === 'right' ? n : 0;
    const dy = dir === 'up' ? -n : dir === 'down' ? n : 0;
    await world.controls.drag(world.target(arg(call, 'target')), dx, dy);
  },
  TOUCH,
);

// 81: the user goes back
// The browser's back button (`page.goBack`). Back on the map leaves the page as the browser does: the tab
// then shows what it showed before the app, and the app no longer runs (a later step that needs it fails).
defineStep(81, async (world) => {
  await world.controls.back();
});

// 82: the user taps outside the dialog
// A tap 4 pt inside a corner of the window (or the middle of an edge) that lies outside the one open
// dialog (`<dialog open>`, `role="dialog"` or `role="alertdialog"`); on a modal dialog it lands on its
// backdrop. Fails when no dialog, or more than one, is open, or the dialog fills the window.
defineStep(82, async (world) => {
  await world.controls.tapOutsideDialog();
});

// 84: the user types {text}( in {target})
// Key by key, at the cursor, into the target (focused first) or the focused field; fails when no field has
// the focus. All at the current S: S does not move between the keys.
defineStep(84, async (world, call) => {
  const target = optionals(call)[0] === true ? world.target(arg(call, 'target')) : null;
  await world.controls.type(target, world.written(arg(call, 'text')));
});

// 85: the user replaces the text of {target} with {text}
// One change: the whole text is selected and replaced in one input event (Playwright's `fill`).
defineStep(85, async (world, call) => {
  await world.controls.replace(world.target(arg(call, 'target')), world.written(arg(call, 'text')));
});

// 86: the user presses {text}( on {target})
// A key of the row's list, on the target (focused first) or on whatever has the focus. σ when the key goes
// to `#map` or an element inside it (5.3).
defineStep(86, async (world, call) => {
  const on = optionals(call)[0] === true ? world.target(arg(call, 'target')) : undefined;
  const ids = await world.controls.press(text(arg(call, 'text')), on);
  if (onMap(ids)) world.requestSettle();
});

// 87: the user performs the accessibility action {text} on {target}
// D8 decision 10: the key that the target's accessible description names for the action (`Zoom in (+)`,
// `Later (Right)`; the forms the parser reads are documented at `keyOfAction`), pressed on the target,
// focused first. σ on `#map` and inside it.
defineStep(87, async (world, call) => {
  const on = world.target(arg(call, 'target'));
  const ids = await world.controls.perform(text(arg(call, 'text')), on);
  if (onMap(ids)) world.requestSettle();
});

// 88: the user turns {target} on/off
// Taps the switch (the target, or the one switch inside it) unless `aria-checked` already says so.
defineStep(88, async (world, call) => {
  await world.controls.turn(world.target(arg(call, 'target')), alternatives(call)[0] === 'on');
});

// 89: the user moves the slider {target} to {text}
// The finger goes down where the slider shows its current value, then moves along it in moves of at most
// half a stop (and at most 20 pt), first to its right end and then to its left end, and stops at the first
// point at which the value text is the text; it lifts there. The value text is read after each move, once
// the app is idle. Fails, naming the value texts passed, when no stop has the text.
// Chromium only (a touch by CDP, D5.5); with the mouse after step 47 it is a drag of the mouse.
defineStep(
  89,
  async (world, call) => {
    await world.controls.slide(world.target(arg(call, 'target')), world.written(arg(call, 'text')), false);
  },
  TOUCH,
);

// 90: the user moves the slider {target} to {text} without letting go
// As step 89, and the finger stays down until step 91. Chromium only, as step 89.
defineStep(
  90,
  async (world, call) => {
    await world.controls.slide(world.target(arg(call, 'target')), world.written(arg(call, 'text')), true);
  },
  TOUCH,
);

// 91: the user lets go of the slider
// Lifts the finger that step 90 holds, where it is; fails when none is held. Chromium only, as step 89.
defineStep(
  91,
  async (world) => {
    await world.controls.letGo();
  },
  TOUCH,
);

// 92: the user picks {date} in the date dialog
// D8: fails at once when the date lies outside `data-min` to `data-max` of `#date-dialog`. The month shown
// is the month of most of its day buttons (`[data-date]`); the definition taps `previous-month` or
// `next-month` one month at a time, each tap followed by idle, until the date's month shows, then taps the
// day. Each tap must show the next month; a disabled day or month button fails.
defineStep(92, async (world, call) => {
  const d = date(arg(call, 'date'));
  const written = `${d.y}-${String(d.m).padStart(2, '0')}-${String(d.d).padStart(2, '0')}`;
  await world.controls.pickDate(written);
});

// 93: the user picks {clock} in the clock dialog
// D8: chooses the option `HH` (its text, else its value) of `select[data-part="hour"]`, then `MM` of
// `select[data-part="minute"]`, in `#time-dialog`, as a browser lets a user choose (`selectOption`: input
// and change events).
defineStep(93, async (world, call) => {
  const c = clock(arg(call, 'clock'));
  await world.controls.pickClock(c.h, c.min);
});

// 94: the user searches for {text}
// Taps `#coordinates-label`, types the text into the focused field as step 84 does, then 1 s passes. The
// app is idle after each part, as after a step.
defineStep(94, async (world, call) => {
  await world.controls.tap({ kind: 'id', id: 'coordinates-label' });
  await world.idle();
  await world.controls.type(null, world.written(arg(call, 'text')));
  await world.clock.advance(1000);
});

// 95: the user selects the date {date}
// Taps `#date-button`, picks the date (step 92), taps `#date-dialog-ok`; idle after each part.
defineStep(95, async (world, call) => {
  const d = date(arg(call, 'date'));
  await world.controls.tap({ kind: 'id', id: 'date-button' });
  await world.idle();
  await world.controls.pickDate(`${d.y}-${String(d.m).padStart(2, '0')}-${String(d.d).padStart(2, '0')}`);
  await world.idle();
  await world.controls.tap({ kind: 'id', id: 'date-dialog-ok' });
});

// 96: the user selects the time {clock}
// Taps `#selected-time`, picks the time (step 93), taps `#time-dialog-ok`; idle after each part.
defineStep(96, async (world, call) => {
  const c = clock(arg(call, 'clock'));
  await world.controls.tap({ kind: 'id', id: 'selected-time' });
  await world.idle();
  await world.controls.pickClock(c.h, c.min);
  await world.idle();
  await world.controls.tap({ kind: 'id', id: 'time-dialog-ok' });
});

// 97: the user chooses {text} for {text}
// On `#settings-page`: taps the entry whose label is the second text (the one element of that whole
// visible text, inside a button: the entry), then, in `#choice-dialog`, the option whose visible text is
// the first. Idle between the two taps.
defineStep(97, async (world, call) => {
  const [option, entry] = args(call, 'text').map((t) => world.written(t)) as [string, string];
  const page = { kind: 'id', id: 'settings-page' } as const;
  const labelTarget = { kind: 'text', text: entry } as const;
  const found = await world.one(labelTarget, page);
  const inEntry = await found.evaluate((element) => element.closest('button, [role="button"]') !== null);
  if (!inEntry) throw new Error(`${targetText(labelTarget)} on the Settings page is no choice entry`);
  await world.controls.tap(labelTarget, page);
  await world.idle();
  await world.controls.tap({ kind: 'text', text: option }, { kind: 'id', id: 'choice-dialog' });
});

// 98: the user scrolls {target} up/down by {n} pt
// Sets the scroll offset of the target's scrolling element (the target where it scrolls, else the nearest
// element around it that scrolls, else the page) by n pt; down moves the content up. At an end it scrolls
// as far as it goes.
defineStep(98, async (world, call) => {
  const n = num(arg(call, 'n'));
  await world.controls.scrollBy(world.target(arg(call, 'target')), alternatives(call)[0] === 'down' ? n : -n);
});

// 99: the user scrolls {target} until {target} is in view
// The second target is looked for inside the first. Each scrolling element between them, and the one
// that holds the first where it does not scroll itself, is scrolled by the least that brings the second
// into its visible part (its top first where it is taller). Fails when the element is still outside the
// window.
defineStep(99, async (world, call) => {
  const [outer, inner] = args(call, 'target').map((t) => world.target(t)) as [
    ReturnType<typeof world.target>,
    ReturnType<typeof world.target>,
  ];
  await world.controls.scrollTo(inner, outer);
});

// 221: the text/bounds of {target} is/are noted as {label}
// A text: the visible text of 3.4 (`world.text.of`), a string. Bounds: the visible bounds of 6.11 as
// `world.boxes.of` reads them (package 12), a box in pt; step 226 compares with the same reading.
defineStep(221, async (world, call) => {
  const target = world.target(arg(call, 'target'));
  const name = label(arg(call, 'label'));
  if (alternatives(call)[0] === 'text') world.notes.note(name, await world.text.of(target));
  else world.notes.note(name, await world.boxes.of(target));
});
