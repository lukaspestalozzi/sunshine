// The lines of the debug box (CFG-4; D4.8, D4.11), for `DebugBox.tsx`.
//
// While a debug switch is on, the box gives that group's lines, the groups in the order of CFG-4
// (`Timings`, `Tiles`, `Day state`, `Agreement check`). Each group gives the lines of `DEBUG_LINES`
// in their order, then any other line that a producer has set in the group, in the order in which
// they were first set. Every line reads `<label>: <value>`, its value the latest since the launch; a
// line that no producer has set yet says so in words (STATE-1).

import type { Settings } from '../../data/settings-format.ts';
import { DEBUG_LINES, type DebugGroup } from '../../engine/stats.ts';

/** The groups in CFG-4's order, each with the setting of its switch. */
/** The settings of the four switches. */
export type DebugSwitches = Pick<Settings, 'debugTimings' | 'debugTiles' | 'debugDayState' | 'debugAgreement'>;

export const DEBUG_GROUPS: readonly { readonly group: DebugGroup; readonly setting: keyof DebugSwitches }[] = [
  { group: 'timings', setting: 'debugTimings' },
  { group: 'tiles', setting: 'debugTiles' },
  { group: 'day-state', setting: 'debugDayState' },
  { group: 'agreement', setting: 'debugAgreement' },
];

/** The value of a line that no producer has set yet (STATE-1: an absent value is said in words). */
export const NOT_YET = 'none yet';

export interface DebugLine {
  readonly group: DebugGroup;
  readonly label: string;
  readonly value: string;
  /** Whether a producer has set the line since the launch. */
  readonly set: boolean;
}

/** Whether any debug switch is on: then the map screen shows the box (CFG-4). */
export function anyDebugSwitch(settings: DebugSwitches): boolean {
  return DEBUG_GROUPS.some((g) => settings[g.setting] === true);
}

/** The lines that the box gives for the switches that are on. */
export function debugLines(
  settings: DebugSwitches,
  lines: ReadonlyMap<string, string>,
  groupOf: (label: string) => DebugGroup | undefined,
): DebugLine[] {
  const out: DebugLine[] = [];
  for (const { group, setting } of DEBUG_GROUPS) {
    if (settings[setting] !== true) continue;
    const known = DEBUG_LINES[group];
    for (const label of known) {
      const value = lines.get(label);
      out.push({ group, label, value: value ?? NOT_YET, set: value !== undefined });
    }
    for (const [label, value] of lines) {
      if (!known.includes(label) && groupOf(label) === group) out.push({ group, label, value, set: true });
    }
  }
  return out;
}

/** A line as the box shows it: `<label>: <value>`, the form that step 225's definition reads. */
export function lineText(line: Pick<DebugLine, 'label' | 'value'>): string {
  return `${line.label}: ${line.value}`;
}

/** The place of a line in the box (its flex order): in CFG-4's order while the box holds every line; while
 *  the layout cuts the box (VIEW-11: the debug lines give way first), the lines that no producer has set yet
 *  go to the end, so that they give way before the lines that hold a value. */
export function cutOrder(set: boolean, cut: boolean): 0 | 1 {
  return cut && !set ? 1 : 0;
}
