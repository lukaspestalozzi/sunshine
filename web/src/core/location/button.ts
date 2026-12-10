/**
 * The location button's three states and the table of LOC-3 (LOC-2, LOC-5, LOC-10, LOC-13, LOC-14):
 * what a tap does in each state for what it finds, and how a fresh position, a position turning old
 * and access found withdrawn change the state. The button is idle at launch (LOC-2).
 */

export type ButtonState = 'idle' | 'waiting' | 'ready';

/**
 * What a tap finds when it reads the access and the device (LOC-3's rows, LOC-7): access not
 * allowed; access allowed (precise or approximate) with location switched off; allowed and on.
 */
export type TapFinding = 'not-allowed' | 'switched-off' | 'on';

/**
 * What the app does for a tap: ask for access (LOC-4), show the switched-off notice (LOC-10), start
 * waiting (LOC-14), stop waiting (the updates go on), or centre the map on the position (LOC-13).
 */
export type TapAction = 'ask' | 'switched-off-notice' | 'wait' | 'stop-waiting' | 'centre';

export interface TapResult {
  readonly next: ButtonState;
  readonly action: TapAction;
  /** A tap that finds access not allowed finds it withdrawn: the dot goes (LOC-3, LOC-11). */
  readonly removeDot: boolean;
}

export const LAUNCH_STATE: ButtonState = 'idle';

/** LOC-3, the rows of a tap. */
export function tap(state: ButtonState, finding: TapFinding): TapResult {
  switch (finding) {
    case 'not-allowed':
      return { next: 'idle', action: 'ask', removeDot: true };
    case 'switched-off':
      return { next: 'idle', action: 'switched-off-notice', removeDot: false };
    case 'on':
      if (state === 'idle') return { next: 'waiting', action: 'wait', removeDot: false };
      if (state === 'waiting') return { next: 'idle', action: 'stop-waiting', removeDot: false };
      return { next: 'ready', action: 'centre', removeDot: false };
  }
}

/** LOC-3: a fresh position makes the button ready from every state. */
export function freshPositionArrived(_state: ButtonState): ButtonState {
  return 'ready';
}

/** LOC-3: when the position turns old (LOC-12) a ready button turns idle; waiting goes on. */
export function positionTurnedOld(state: ButtonState): ButtonState {
  return state === 'ready' ? 'idle' : state;
}

/** LOC-3: access found withdrawn when it is read (LOC-7) leaves the button idle, without a notice. */
export function accessFoundWithdrawn(_state: ButtonState): ButtonState {
  return 'idle';
}
