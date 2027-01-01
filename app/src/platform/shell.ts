import { batch, computed, type ReadonlySignal, signal } from '@preact/signals';
import { isoDate, knownZone } from '../core/time';
import { textOf } from './gate';
import { windowKeyboard } from './keyboard';
import type { Access, Fix, KeptContent, KeptTiles, Locator, Pickers, Port, Shelves, Start, TileAnswer, Trail } from './port';

/*
 * What a phone app's shell and the page say to each other (AD-2). Both shells keep to this file.
 *
 * Window. Before the page runs, the shell sets `window.sunshineWindow`. At every change it sets it
 * again and sends the event `sunshinewindow` to the window.
 *
 * Asking. The page asks the shell for paths:
 * - `tiles/<source>/<z>/<x>/<y>`: a tile;
 * - `stored/<source>/<z>/<x>/<y>`: the same tile if it is stored, whatever its age, and "unavailable" if not;
 * - `search?<question>`: Photon's answer to the question, which goes to it as it is;
 * - `shelves/<shelf>`: every text on a shelf, the one that was put there first before the others, each on its own line;
 * - `shelves/<shelf>?<key>`: the text under a key. "Not published" says that there is none. The key is a question, so it holds
 *   nothing that an address would write in another way.
 *
 * On the iPhone, the page fetches the path from its own address. The shell answers 200 with the content and where it came
 * from in the header `Sunshine-From`, `network` or `storage`, 404 for "not published" and 503 for "unavailable". Aborting
 * the fetch drops the request.
 *
 * On Android, the shell gives the page the object `sunshineAsk`. The page sends it `get <id> <path>` and `drop <id>`. The
 * shell answers a `get` that was not dropped with one ArrayBuffer: the id and the number of the answer (`ANSWERS`) as 32-bit
 * little-endian numbers, and after them the content.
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
 * - `sunshineClearTiles`: an empty text, to remove all kept tiles that belong to no region. The shell answers with the event
 *   `sunshinecleared` to the window, a `CustomEvent` whose `detail` says whether that worked, `true` or `false`.
 * - `sunshineAddRegion`: a region to download, as JSON: `{ "id": …, "text": …, "ranges": [{ "source": …, "z": …, "west": …,
 *   "north": …, "east": …, "south": … }, …] }`. The numbers of the tiles include both ends. For each source, the shell loads the
 *   ranges in this order.
 * - `sunshineChangeRegion`: another text for a region, as JSON: `{ "id": …, "text": … }`.
 * - `sunshineDeleteRegion`: the id of a region that is deleted. It is gone from `sunshineRegions` at once.
 * - `sunshineShelve`: texts to put on a shelf, as JSON: `{ "shelf": …, "limit": …, "rows": [[key, text], …] }`. Each takes the
 *   place of the one with the same key. The shell then removes the oldest beyond the limit. No text has a line break.
 * - `sunshineClearShelves`: an empty text, to clear all shelves. The answer is the event `sunshineshelvescleared`, as for the
 *   tiles.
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
 * Location. Before the page runs, the shell sets `window.sunshineLocation`: the access that the app has, and whether the phone's
 * location is switched on. At every change it sets it again and sends the event `sunshinelocation` to the window. The page
 * sends texts to these objects:
 * - `sunshineAskLocation`: an empty text, to ask the user for access. The shell answers with the event `sunshinelocationasked`,
 *   a `CustomEvent` whose `detail` says how that ended: `allowed`, `refused`, or `refused before` where the phone shows no
 *   dialog any more. By then it has said the new access.
 * - `sunshinePosition`: `watch` to get positions, as exact as the phone can and about one a second, `again` to ask for one
 *   now, and `stop`. The shell gives them only while the app is in front, and writes them down nowhere. Each is the event
 *   `sunshineposition`, a `CustomEvent` whose `detail` is a `Fix`. After `watch` and `again`, the first can be one from
 *   earlier. A page that starts wants none.
 * - `sunshineOpenSettings`: opens the phone's settings, `app` those of the app and `location` those of the location. An iPhone
 *   has only the first ones for an app to open.
 *
 * Regions. Before the page runs, the shell sets `window.sunshineRegions`, a `KeptContent`. At every change it sets it again and
 * sends the event `sunshineregions` to the window: at once when the list or a state changes, and about twice a second while a
 * download goes on. While the app isn't in front, it can wait until the return.
 *
 * Network. Before the page runs, the shell sets `window.sunshineOnline`. At every change it sets it again
 * and sends the event `sunshineonline` to the window.
 *
 * Limits. Before the page runs, the shell sets `window.sunshineSlowed`: whether the limits for a server have held a request back
 * for 2 s that is still needed. At every change it sets it again and sends the event `sunshineslowed` to the window.
 */

export interface ShellWindow {
  /** The phone's text size, 1 at the default. */
  readonly textScale: number;
  /** What the system covers, in pt. Without it, the page asks the web view. */
  readonly insets?: { readonly top: number; readonly right: number; readonly bottom: number; readonly left: number };
  /** How far the keyboard reaches up from the window's lower edge, in pt. Without it, the page asks the web view. */
  readonly keyboard?: number;
  /** Whether a screen reader is on. */
  readonly isReadAloud: boolean;
}

/** Android's object for asking. */
export interface ShellAsk {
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
  | 'sunshineAddRegion'
  | 'sunshineChangeRegion'
  | 'sunshineDeleteRegion'
  | 'sunshineShelve'
  | 'sunshineClearShelves'
  | 'sunshinePickDate'
  | 'sunshinePickTime'
  | 'sunshineAskLocation'
  | 'sunshinePosition'
  | 'sunshineOpenSettings';
type ShellInboxes = { readonly [Name in ShellInbox]: { postMessage(message: string): void } };

declare global {
  interface Window extends Partial<ShellInboxes> {
    sunshineWindow?: ShellWindow;
    sunshineAsk?: ShellAsk;
    sunshineStart?: Start & Pick<Port, 'settings'>;
    sunshineOnline?: boolean;
    sunshineSlowed?: boolean;
    sunshineTimeZone?: string;
    sunshineRegions?: KeptContent;
    sunshineLocation?: { readonly access: Exclude<Access, 'unknown'>; readonly isOn: boolean };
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

/** How much of the window the keyboard covers, as the shell or the web view says it. Old web views on Android say nothing. */
export function followShellKeyboard(): ReadonlySignal<number> {
  const ofShell = signal(0);
  const read = () => {
    ofShell.value = window.sunshineWindow?.keyboard ?? 0;
  };
  read();
  window.addEventListener('sunshinewindow', read);
  const ofWindow = windowKeyboard();
  return computed(() => Math.max(ofShell.value, ofWindow.value));
}

/** Whether a screen reader is on, as the shell says it. */
export function followShellReader(): ReadonlySignal<boolean> {
  const read = () => (window.sunshineWindow as ShellWindow).isReadAloud;
  const isReadAloud = signal(read());
  window.addEventListener('sunshinewindow', () => {
    isReadAloud.value = read();
  });
  return isReadAloud;
}

/** Whether the phone has working internet, as the shell says it. */
export function followShellNetwork(): ReadonlySignal<boolean> {
  const isOnline = signal(window.sunshineOnline as boolean);
  window.addEventListener('sunshineonline', () => {
    isOnline.value = window.sunshineOnline as boolean;
  });
  return isOnline;
}

/** Whether the shell's own limits slow the page down (STATE-2). */
export function followShellLimits(): ReadonlySignal<boolean> {
  const isSlowed = signal(window.sunshineSlowed as boolean);
  window.addEventListener('sunshineslowed', () => {
    isSlowed.value = window.sunshineSlowed as boolean;
  });
  return isSlowed;
}

/** The phone's time zone, as the shell says it. */
export function followShellTimeZone(): ReadonlySignal<string> {
  // The phone may know a zone that is newer than its web view. Then the web view's own choice has to do.
  const read = () => knownZone(window.sunshineTimeZone as string, new Intl.DateTimeFormat().resolvedOptions().timeZone);
  const zone = signal(read());
  window.addEventListener('sunshinetimezone', () => {
    zone.value = read();
  });
  return zone;
}

/** Sends a text to the shell. */
export function tellShell(inbox: ShellInbox, text: string): void {
  const object = window[inbox] ?? window.webkit?.messageHandlers[inbox];
  if (!object) throw new Error(`The shell has no ${inbox}`);
  object.postMessage(text);
}

/** Tells the shell to clear something, and gives back what it says in the end. */
const clearing = (inbox: ShellInbox, event: string) => () =>
  new Promise<boolean>((resolve) => {
    window.addEventListener(event, (answer) => resolve((answer as CustomEvent<boolean>).detail), { once: true });
    tellShell(inbox, '');
  });

/** The tiles that the phone keeps. */
export function shellKeptTiles(ask: Ask): KeptTiles {
  const said = () => {
    if (!window.sunshineRegions) throw new Error('The shell says nothing about the regions');
    return window.sunshineRegions;
  };
  const content = signal(said());
  window.addEventListener('sunshineregions', () => {
    content.value = said();
  });
  return {
    content,
    stored: (source, z, x, y, signal) => ask(`stored/${source}/${z}/${x}/${y}`, signal),
    limit: (mebibytes) => tellShell('sunshineTilesLimit', String(mebibytes)),
    clear: clearing('sunshineClearTiles', 'sunshinecleared'),
    addRegion: (id, text, ranges) => tellShell('sunshineAddRegion', JSON.stringify({ id, text, ranges })),
    changeRegion: (id, text) => tellShell('sunshineChangeRegion', JSON.stringify({ id, text })),
    deleteRegion: (id) => tellShell('sunshineDeleteRegion', String(id)),
  };
}

/** The shelves in the phone's own storage. */
export function shellShelves(ask: Ask): Shelves {
  const text = async (path: string) => textOf(await ask(path, new AbortController().signal));
  return {
    all: async (shelf) => (await text(`shelves/${shelf}`))?.split('\n').filter(Boolean) ?? [],
    get: (shelf, key) => text(`shelves/${shelf}?${key}`),
    put: (shelf, limit, rows) => tellShell('sunshineShelve', JSON.stringify({ shelf, limit, rows })),
    clear: clearing('sunshineClearShelves', 'sunshineshelvescleared'),
  };
}

const two = (value: number) => String(value).padStart(2, '0');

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
    const [year, month, day] = (await pick('sunshinePickDate', dates.map(isoDate).join(' '))) ?? [];
    return year && month && day ? { year, month, day } : null;
  },
  time: async (selected) => {
    const [hour, minute, ...rest] = (await pick('sunshinePickTime', `${two(Math.floor(selected / 60))}:${two(selected % 60)}`)) ?? [];
    // Three numbers are a date.
    return hour === undefined || minute === undefined || rest.length > 0 ? null : hour * 60 + minute;
  },
};

/** The phone's own location service. */
export function shellLocator(): Locator {
  const said = () => {
    if (!window.sunshineLocation) throw new Error('The shell says nothing about the location');
    return window.sunshineLocation;
  };
  const access = signal<Access>(said().access);
  const isOn = signal(said().isOn);
  window.addEventListener('sunshinelocation', () =>
    batch(() => {
      access.value = said().access;
      isOn.value = said().isOn;
    }),
  );
  return {
    access,
    isOn,
    ask: () =>
      new Promise((resolve) => {
        window.addEventListener('sunshinelocationasked', (event) => resolve((event as CustomEvent).detail), { once: true });
        tellShell('sunshineAskLocation', '');
      }),
    watch: (got) => {
      const hear = (event: Event) => got((event as CustomEvent<Fix>).detail);
      window.addEventListener('sunshineposition', hear);
      tellShell('sunshinePosition', 'watch');
      return {
        again: () => tellShell('sunshinePosition', 'again'),
        stop: () => {
          window.removeEventListener('sunshineposition', hear);
          tellShell('sunshinePosition', 'stop');
        },
      };
    },
    openSettings: (which) => tellShell('sunshineOpenSettings', which),
  };
}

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
  return {
    steps,
    open: (step) => change([...steps.peek(), step]),
    back,
    close: () => change([]),
    replace: (step) => change([step]),
  };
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

/** Asks the shell for a path. Its content can be something else than a tile. */
export type Ask = (path: string, signal: AbortSignal) => Promise<TileAnswer>;

/** The iPhone's way. */
export const fetchFromShell: Ask = async (path, signal) => {
  const response = await fetch(path, { signal });
  if (response.status === 200) {
    const from = response.headers.get('Sunshine-From');
    if (from !== 'network' && from !== 'storage') throw new Error(`The shell gave ${path} from ${from}`);
    return { kind: 'tile', from, data: await response.arrayBuffer() };
  }
  if (response.status === 404) return { kind: 'not published' };
  if (response.status === 503) return { kind: 'unavailable' };
  throw new Error(`The shell answered ${response.status} for ${path}`);
};

/** Android's way. */
export function messageShell(shell: ShellAsk): Ask {
  const open = new Map<number, (answer: TileAnswer) => void>();
  let lastId = 0;
  shell.onmessage = ({ data }) => {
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
        shell.postMessage(`drop ${id}`);
        reject(signal.reason);
      };
      signal.addEventListener('abort', drop, { once: true });
      open.set(id, (answer) => {
        open.delete(id);
        signal.removeEventListener('abort', drop);
        resolve(answer);
      });
      shell.postMessage(`get ${id} ${path}`);
    });
}
