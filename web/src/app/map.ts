/**
 * The map's state beyond the camera (DOM-11, DOM-12, MAP-5, MAP-6): the map's size, whether the
 * camera is at rest, whether the user has moved the map in this launch, the moves that do not
 * animate (a chosen search result, the location button, the first fix of `My location`), the last
 * view kept, and the layers that other features draw on the map.
 *
 * DOM-12: the camera is at rest while no gesture, fling or animation moves it (each holds a move
 * from its start to its end) and no wheel event came within the last 150 ms of S (D7). Rest begins
 * at the instant the last move ends, so what waits for it starts at once.
 *
 * Environment-free: S comes from the clock port; real-time motions live in the UI (ui/motion.ts).
 */
import { computed, signal } from '@preact/signals';
import type { ReadonlySignal, Signal } from '@preact/signals';
import type { Clock, TimerHandle } from '../ports/clock';
import type { Unsubscribe } from '../ports/device';
import type { CameraView } from './camera';
import { clampView, sameView } from './camera';

/** D7: the camera rests this long (S) after the last wheel event. */
export const WHEEL_REST_MS = 150;

export interface MapSize {
  /** The map's width and height in pt: the whole window (UI-10). */
  readonly width: number;
  readonly height: number;
}

/**
 * Draws a layer of the map for a frame (the overlay, SHADE-8): the canvas is the layer's, sized to
 * the map at the device's pixel ratio and cleared; `view` and `size` are the frame's.
 */
export type LayerPainter = (ctx: CanvasRenderingContext2D, view: CameraView, size: MapSize, pixelRatio: number) => void;

export interface MapState {
  readonly camera: Signal<CameraView>;
  readonly size: ReadonlySignal<MapSize>;
  setSize(size: MapSize): void;
  /** DOM-12. */
  readonly atRest: ReadonlySignal<boolean>;
  /** MAP-5: the user has moved the map in this launch (a gesture, a tap to centre, a search result). */
  readonly userMoved: ReadonlySignal<boolean>;
  /** A gesture, tap, wheel or key of the user acts on the map (ABOUT-1, MAP-5). */
  userAction(): void;
  /** The camera moves until the returned function is called (a gesture, a fling, an animation). */
  beginMove(): () => void;
  /** A wheel event: the camera moves until WHEEL_REST_MS of S have passed without another. */
  wheelTick(): void;
  /** Sets the camera within its limits (MAP-1, DOM-2). */
  set(view: CameraView): void;
  /**
   * Shows the map at `view` at once, ending any motion (SRCH-27, LOC-13, UI-52: no animation).
   * `byUser`: a chosen search result or a tap counts as a move by the user (MAP-5).
   */
  jumpTo(view: CameraView, byUser: boolean): void;
  /**
   * MAP-5 `My location`: the first fresh position after launch moves the map there once, keeping
   * the zoom, unless the user moved the map before. Returns whether it moved.
   */
  moveToFirstFix(at: { lat: number; lon: number }): boolean;
  /** Ends every running motion now (a jump, a hidden page). */
  interruptMotions(): void;
  onInterrupt(listener: () => void): Unsubscribe;
  /** The overlay's painter, drawn into `#overlay-layer` at every frame; null: nothing. */
  readonly overlayPainter: Signal<LayerPainter | null>;
  /** Asks for a new frame (a layer's content changed). */
  invalidate(): void;
  onInvalidate(listener: () => void): Unsubscribe;
}

export interface MapStateDeps {
  readonly clock: Clock;
  readonly camera: Signal<CameraView>;
  readonly startAtMyLocation: () => boolean;
  /** ABOUT-1: the first map gesture or tap collapses the attribution card. */
  readonly onUserAction: () => void;
  /** MAP-6: called when the camera comes to rest after a move, to keep the last view. */
  readonly onRestAfterMove: (view: CameraView) => void;
  readonly initialSize: MapSize;
}

export function createMapState(deps: MapStateDeps): MapState {
  const { clock, camera } = deps;
  const size = signal<MapSize>(deps.initialSize);
  const moves = signal(0);
  const wheeling = signal(false);
  const userMoved = signal(false);
  const atRest = computed(() => moves.value === 0 && !wheeling.value);
  const interruptListeners = new Set<() => void>();
  const invalidateListeners = new Set<() => void>();
  let wheelTimer: TimerHandle | null = null;
  let firstFixDone = false;
  let movedSinceRest = false;

  camera.subscribe(() => {
    movedSinceRest = true;
  });
  movedSinceRest = false;
  atRest.subscribe((rest) => {
    if (rest && movedSinceRest) {
      movedSinceRest = false;
      deps.onRestAfterMove(camera.peek());
    }
  });

  const state: MapState = {
    camera,
    size,
    setSize(next) {
      const current = size.peek();
      if (current.width !== next.width || current.height !== next.height) size.value = next;
    },
    atRest,
    userMoved,
    userAction() {
      userMoved.value = true;
      deps.onUserAction();
    },
    beginMove() {
      moves.value++;
      let ended = false;
      return () => {
        if (ended) return;
        ended = true;
        moves.value--;
      };
    },
    wheelTick() {
      if (wheelTimer !== null) clock.clearTimeout(wheelTimer);
      wheeling.value = true;
      wheelTimer = clock.setTimeout(() => {
        wheelTimer = null;
        wheeling.value = false;
      }, WHEEL_REST_MS);
    },
    set(view) {
      const next = clampView(view);
      if (!sameView(next, camera.peek()) || next.lon !== camera.peek().lon) camera.value = next;
    },
    jumpTo(view, byUser) {
      state.interruptMotions();
      if (byUser) userMoved.value = true;
      const end = state.beginMove();
      state.set(view);
      end();
    },
    moveToFirstFix(at) {
      if (firstFixDone || !deps.startAtMyLocation()) return false;
      firstFixDone = true;
      if (userMoved.peek()) return false;
      state.jumpTo({ lat: at.lat, lon: at.lon, zoom: camera.peek().zoom }, false);
      return true;
    },
    interruptMotions() {
      for (const listener of [...interruptListeners]) listener();
    },
    onInterrupt(listener) {
      interruptListeners.add(listener);
      return () => interruptListeners.delete(listener);
    },
    overlayPainter: signal<LayerPainter | null>(null),
    invalidate() {
      for (const listener of [...invalidateListeners]) listener();
    },
    onInvalidate(listener) {
      invalidateListeners.add(listener);
      return () => invalidateListeners.delete(listener);
    },
  };
  return state;
}
