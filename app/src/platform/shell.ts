import { type ReadonlySignal, signal } from '@preact/signals';
import type { CalendarDate } from '../core/time';
import type { Pickers, Port, Start, TileAnswer, Trail } from './port';

/*
 * What a phone app's shell and the page say to each other (AD-2). Both shells keep to this file.
 *
 * Window. Before the page runs, the shell sets `window.sunshineWindow`. At every change it sets it
 * again and sends the event `sunshinewindow` to the window.
 *
 * Tiles on the iPhone. The page fetches `tiles/<source>/<z>/<x>/<y>` from its own address. The shell
 * answers 200 with the tile and where it came from in the header `Sunshine-From`, `network` or `storage`,
 * 404 for "not published" and 503 for "unavailable". Aborting the fetch drops the request.
 *
 * Tiles on Android. The shell gives the page the object `sunshineTiles`. The page sends it
 * `get <id> <source>/<z>/<x>/<y>` and `drop <id>`. The shell answers a `get` that was not dropped
 * with one ArrayBuffer: the id and the number of the answer (`ANSWERS`) as 32-bit little-endian numbers,
 * and after them the tile.
 * (Android's web view would hold a thread for each fetch that waits in the shell's gate.)
 *
 * Start, state and settings. Before the page runs, the shell sets `window.sunshineStart`.
 *
 * The page sends texts to these objects, on the iPhone to the message handlers of these names:
 * - `sunshineState`: its state for the next start;
 * - `sunshineSettings`: the settings, whenever one has changed;
 * - `sunshineBack`: whether the way back leads through the page, `true` or `false`. While it does, the
 *   shell answers the phone's own way back with the event `sunshineback` to the window. Else it leaves
 *   the app as the phone does. At the start it doesn't. The iPhone's way back is a swipe: when it begins,
 *   the shell sends the event `sunshineswipe`.
 * - `sunshineScreenOn`: whether the screen stays on while the app is in front, `true` or `false`. At the
 *   start it doesn't.
 * - `sunshineTilesLimit`: how many MiB of tiles the shell keeps at most, for each source. The page says it at every
 *   start, too, but by then the shell knows it from the last time.
 * - `sunshineClearTiles`: an empty text, to remove all kept tiles. The shell answers with the event `sunshinecleared`
 *   to the window, a `CustomEvent` whose `detail` says whether that worked, `true` or `false`.
 * - `sunshinePickDate`: opens the phone's date picker. The text has three dates such as `2026-12-27`, with a space
 *   between them: the selected one, and the first and the last that can be chosen.
 * - `sunshinePickTime`: opens the phone's clock picker at a time such as `15:30`.
 *   The shell answers both with the event `sunshinepicked` to the window, a `CustomEvent` whose `detail` is the chosen
 *   date or time, written in the same way, or null when the picker was closed in any other way than with `OK`. While a
 *   picker is open, the shell ignores a request for another one. The answer of the first then reaches both requests.
 *
 * Time zone. Before the page runs, the shell sets `window.sunshineTimeZone` to the IANA name of the phone's zone. When the
 * app returns to the front, it sets it again and sends the event `sunshinetimezone` to the window.
 *
 * Network. Before the page runs, the shell sets `window.sunshineOnline`. At every change it sets it again
 * and sends the event `sunshineonline` to the window.
 */

export interface ShellWindow {
  /** The phone's text size, 1 at the default. */
  readonly textScale: number;
  /** What the system covers, in pt. Without it, the page asks the web view. */
  readonly insets?: { readonly top: number; readonly right: number; readonly bottom: number; readonly left: number };
}

/** Android's object for tiles. */
export interface ShellTiles {
  postMessage(message: string): void;
  onmessage: ((event: MessageEvent<ArrayBuffer>) => void) | null;
}

/** The names of the objects on both phones that take texts from the page. */
type ShellInbox =
  | 'sunshineState'
  | 'sunshineSettings'
  | 'sunshineBack'
  | 'sunshineScreenOn'
  | 'sunshineTilesLimit'
  | 'sunshineClearTiles'
  | 'sunshinePickDate'
  | 'sunshinePickTime';
type ShellInboxes = { readonly [Name in ShellInbox]: { postMessage(message: string): void } };

declare global {
  interface Window extends Partial<ShellInboxes> {
    sunshineWindow?: ShellWindow;
    sunshineTiles?: ShellTiles;
    sunshineStart?: Start & Pick<Port, 'settings'>;
    sunshineOnline?: boolean;
    sunshineTimeZone?: string;
    webkit?: { readonly messageHandlers: ShellInboxes };
  }
}

/** The answers in Android's messages, by their number. */
const ANSWERS = [
  { kind: 'tile', from: 'network' },
  { kind: 'tile', from: 'storage' },
  { kind: 'not published' },
  { kind: 'unavailable' },
] as const;
const HEADER_BYTES = 8;

/** Keeps the page's text size and safe area as the shell gives them. */
export function followShellWindow(): void {
  const apply = () => {
    const { textScale, insets } = window.sunshineWindow as ShellWindow;
    const style = document.documentElement.style;
    style.fontSize = `${100 * textScale}%`;
    for (const [side, pt] of Object.entries(insets ?? {})) style.setProperty(`--inset-${side}`, `${pt}px`);
  };
  apply();
  window.addEventListener('sunshinewindow', apply);
}

/** Whether the phone has working internet, as the shell says it. */
export function followShellNetwork(): ReadonlySignal<boolean> {
  const isOnline = signal(window.sunshineOnline as boolean);
  window.addEventListener('sunshineonline', () => {
    isOnline.value = window.sunshineOnline as boolean;
  });
  return isOnline;
}

/** The phone's time zone, as the shell says it. */
export function followShellTimeZone(): ReadonlySignal<string> {
  const zone = signal(knownZone(window.sunshineTimeZone as string));
  window.addEventListener('sunshinetimezone', () => {
    zone.value = knownZone(window.sunshineTimeZone as string);
  });
  return zone;
}

/** The phone may know a zone that is newer than its web view. Then the web view's own choice has to do. */
function knownZone(name: string): string {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: name });
    return name;
  } catch (error) {
    if (!(error instanceof RangeError)) throw error;
    return new Intl.DateTimeFormat().resolvedOptions().timeZone;
  }
}

/** Sends a text to the shell. */
export function tellShell(inbox: ShellInbox, text: string): void {
  const object = window[inbox] ?? window.webkit?.messageHandlers[inbox];
  if (!object) throw new Error(`The shell has no ${inbox}`);
  object.postMessage(text);
}

/** The tiles that the phone keeps. */
export const shellKeptTiles: Port['keptTiles'] = {
  limit: (mebibytes) => tellShell('sunshineTilesLimit', String(mebibytes)),
  clear: () =>
    new Promise((resolve) => {
      const answer = (event: Event) => resolve((event as CustomEvent<boolean>).detail);
      window.addEventListener('sunshinecleared', answer, { once: true });
      tellShell('sunshineClearTiles', '');
    }),
};

const two = (value: number) => String(value).padStart(2, '0');
const textOf = ({ year, month, day }: CalendarDate) => `${year}-${two(month)}-${two(day)}`;

/** Opens a picker of the phone, and gives back what it says in the end. */
const pick = (inbox: ShellInbox, text: string) =>
  new Promise<number[] | null>((resolve) => {
    const answer = (event: Event) => {
      const { detail } = event as CustomEvent<string | null>;
      resolve(detail === null ? null : detail.split(/[-:]/).map(Number));
    };
    window.addEventListener('sunshinepicked', answer, { once: true });
    tellShell(inbox, text);
  });

/** The phone's pickers. */
export const shellPickers: Pickers = {
  date: async (...dates) => {
    const [year, month, day] = (await pick('sunshinePickDate', dates.map(textOf).join(' '))) ?? [];
    return year && month && day ? { year, month, day } : null;
  },
  time: async (selected) => {
    const [hour, minute, ...rest] = (await pick('sunshinePickTime', `${two(Math.floor(selected / 60))}:${two(selected % 60)}`)) ?? [];
    // Three numbers are a date.
    return hour === undefined || minute === undefined || rest.length > 0 ? null : hour * 60 + minute;
  },
};

/** The pages, with the phone's own way back. */
export function shellTrail(): Trail {
  const steps = signal<readonly string[]>([]);
  const change = (now: readonly string[]) => {
    steps.value = now;
    tellShell('sunshineBack', String(now.length > 0));
  };
  const back = () => {
    if (steps.peek().length > 0) change(steps.peek().slice(0, -1));
  };
  window.addEventListener('sunshineback', back);
  dropFingerThatSwipes();
  return { steps, open: (step) => change([...steps.peek(), step]), back };
}

/**
 * A browser ends the page's touch when it takes a swipe for itself, and so does Android. Beside a panel, the iPhone's
 * swipe back begins on the map, and WebKit would go on to tell the map about the finger.
 */
function dropFingerThatSwipes(): void {
  let last: PointerEvent | undefined;
  window.addEventListener(
    'pointerdown',
    (event) => {
      last = event;
    },
    true,
  );
  window.addEventListener('sunshineswipe', () => {
    last?.target?.dispatchEvent(new PointerEvent('pointercancel', { pointerId: last.pointerId, bubbles: true }));
  });
}

export type GetTile = (path: string, signal: AbortSignal) => Promise<TileAnswer>;

/** The iPhone's way. */
export const fetchTile: GetTile = async (path, signal) => {
  const response = await fetch(`tiles/${path}`, { signal });
  if (response.status === 200) {
    const from = response.headers.get('Sunshine-From');
    if (from !== 'network' && from !== 'storage') throw new Error(`The shell gave a tile from ${from}`);
    return { kind: 'tile', from, data: await response.arrayBuffer() };
  }
  if (response.status === 404) return { kind: 'not published' };
  if (response.status === 503) return { kind: 'unavailable' };
  throw new Error(`The shell answered ${response.status} for ${path}`);
};

/** Android's way. */
export function messageTiles(tiles: ShellTiles): GetTile {
  const open = new Map<number, (answer: TileAnswer) => void>();
  let lastId = 0;
  tiles.onmessage = ({ data }) => {
    const header = new DataView(data);
    const id = header.getUint32(0, true);
    const answer = ANSWERS[header.getUint32(4, true)];
    if (!answer) throw new Error('The shell sent an unknown answer');
    // An answer may cross the page's `drop` on the way.
    open.get(id)?.(answer.kind === 'tile' ? { ...answer, data: data.slice(HEADER_BYTES) } : answer);
  };
  return (path, signal) =>
    new Promise((resolve, reject) => {
      signal.throwIfAborted();
      const id = ++lastId;
      const drop = () => {
        open.delete(id);
        tiles.postMessage(`drop ${id}`);
        reject(signal.reason);
      };
      signal.addEventListener('abort', drop, { once: true });
      open.set(id, (answer) => {
        open.delete(id);
        signal.removeEventListener('abort', drop);
        resolve(answer);
      });
      tiles.postMessage(`get ${id} ${path}`);
    });
}
