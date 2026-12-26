import { type ReadonlySignal, signal } from '@preact/signals';
import type { Start, TileAnswer } from './port';

/*
 * What a phone app's shell and the page say to each other (AD-2). Both shells keep to this file.
 *
 * Window. Before the page runs, the shell sets `window.sunshineWindow`. At every change it sets it
 * again and sends the event `sunshinewindow` to the window.
 *
 * Tiles on the iPhone. The page fetches `tiles/<source>/<z>/<x>/<y>` from its own address. The shell
 * answers 200 with the tile, 404 for "not published" and 503 for "unavailable". Aborting the fetch
 * drops the request.
 *
 * Tiles on Android. The shell gives the page the object `sunshineTiles`. The page sends it
 * `get <id> <source>/<z>/<x>/<y>` and `drop <id>`. The shell answers a `get` that was not dropped
 * with one ArrayBuffer: the id and the kind as 32-bit little-endian numbers, and after them the tile.
 * (Android's web view would hold a thread for each fetch that waits in the shell's gate.)
 *
 * Start and state. Before the page runs, the shell sets `window.sunshineStart`. The page sends its state
 * for the next start as a text to the object `sunshineState`, on the iPhone to the message handler of
 * this name.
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

/** Both phones' object for the state. */
interface ShellState {
  postMessage(message: string): void;
}

declare global {
  interface Window {
    sunshineWindow?: ShellWindow;
    sunshineTiles?: ShellTiles;
    sunshineStart?: Start;
    sunshineOnline?: boolean;
    sunshineState?: ShellState;
    webkit?: { readonly messageHandlers: { readonly sunshineState: ShellState } };
  }
}

/** The kinds of answers in Android's messages, by their number. */
const KINDS = ['tile', 'not published', 'unavailable'] as const;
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

export type GetTile = (path: string, signal: AbortSignal) => Promise<TileAnswer>;

/** The iPhone's way. */
export const fetchTile: GetTile = async (path, signal) => {
  const response = await fetch(`tiles/${path}`, { signal });
  if (response.status === 200) return { kind: 'tile', data: await response.arrayBuffer() };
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
    const kind = KINDS[header.getUint32(4, true)];
    if (!kind) throw new Error('The shell sent an unknown kind of answer');
    // An answer may cross the page's `drop` on the way.
    open.get(id)?.(kind === 'tile' ? { kind, data: data.slice(HEADER_BYTES) } : { kind });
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
