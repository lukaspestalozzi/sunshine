/**
 * The pictures of the shown `Sun & shade` steps (SHADE-8): made on engine worker B, in the pauses
 * of the job it runs (`alongside`, services/workers/host.ts), and handed over as bitmaps, so that
 * the main thread only draws them (PERF-2, D77). A step's picture is asked for when the map first
 * draws the step; until it is made, the latest picture made stays where it was (SHADE-11).
 *
 * One picture is made at a time. A step shown while one is being made waits for it and is asked
 * next, replacing any step that waited before it: during a drag of the tape the pictures follow at
 * the pace the worker makes them, and none is thrown away half made. The last few pictures are
 * kept, so that a drag back over them draws at once.
 */
import type { MapView } from '../../core/geo';
import type { StepResult } from '../../core/overlay/day';
import { OVERLAY_PICTURE_JOB, type OverlayPictureArgs, type OverlayPictureValue } from '../../engine/overlay-job';
import type { Work } from '../../ports/work';
import type { WorkerHost } from '../workers/host';

export interface OverlayPicture {
  readonly result: StepResult;
  /** The view of the step's area: the picture covers it, at 1 px per pt. */
  readonly view: MapView;
  readonly image: CanvasImageSource;
  readonly width: number;
  readonly height: number;
}

export interface OverlayPicturesDeps {
  readonly worker: Pick<WorkerHost, 'run'>;
  readonly work: Work;
  /** The image of a picture that came as pixels (a worker without bitmaps). */
  toImage(value: OverlayPictureValue): Promise<CanvasImageSource>;
  /** A picture is ready to draw; `ms` the time it took to make (DEBUG-4 `image`). */
  ready(result: StepResult, ms: number): void;
  /** How many pictures are kept; at least 1. */
  readonly keep?: number;
}

const KEEP = 3;

interface Asked {
  readonly view: MapView;
  readonly result: StepResult;
}

export class OverlayPictures {
  /** The pictures made, least recently made or drawn first. */
  private readonly made = new Map<StepResult, OverlayPicture>();
  /** The picture being made, with what cancels it, and the step that waits for it. */
  private making: (Asked & { readonly controller: AbortController }) | undefined;
  private waiting: Asked | undefined;
  /** The latest picture made or drawn: what stays until the shown step's is made. */
  private latest: OverlayPicture | undefined;
  /** Raised by `clear`: a picture asked for before is not kept. */
  private generation = 0;

  constructor(private readonly deps: OverlayPicturesDeps) {}

  /**
   * What the map draws for the shown step of `view`'s area: its picture once made; until then,
   * having asked for it, the latest picture made, if any.
   */
  draw(view: MapView, result: StepResult): OverlayPicture | undefined {
    const picture = this.made.get(result);
    if (picture !== undefined) {
      this.made.delete(result);
      this.made.set(result, picture);
      this.latest = picture;
      return picture;
    }
    if (this.making === undefined) this.ask({ view, result });
    else if (this.making.result !== result) this.waiting = { view, result };
    return this.latest;
  }

  /** Nothing is shown (the overlay off, or zoomed out): no picture of before may come back. */
  clear(): void {
    this.generation++;
    this.making?.controller.abort();
    this.making = undefined;
    this.waiting = undefined;
    this.latest = undefined;
    for (const picture of this.made.values()) close(picture.image);
    this.made.clear();
  }

  private ask(asked: Asked): void {
    const generation = this.generation;
    const controller = new AbortController();
    const making = { ...asked, controller };
    this.making = making;
    const { view, result } = asked;
    const args: OverlayPictureArgs = {
      view,
      layers: result.layers.map((l) => ({
        view: l.view,
        cellPt: l.cellPt,
        sunAzimuthDeg: l.sunAzimuthDeg,
        packed: l.packed,
        clip: l.clip,
      })),
    };
    const handle = this.deps.worker.run<OverlayPictureValue>(OVERLAY_PICTURE_JOB, args, {
      alongside: true,
      purpose: 'overlay-picture',
      signal: controller.signal,
    });
    void handle.outcome
      .then((outcome) => {
        if (outcome.status !== 'done') return undefined;
        const value = outcome.value;
        const image =
          value.bitmap !== undefined
            ? Promise.resolve<CanvasImageSource>(value.bitmap)
            : this.deps.work.track('overlay: picture', this.deps.toImage(value));
        return image.then((made) => {
          if (this.generation !== generation) {
            close(made);
            return;
          }
          this.keep({ result, view, image: made, width: value.width, height: value.height });
          this.deps.ready(result, value.ms);
        });
      })
      .finally(() => {
        if (this.making !== making) return;
        this.making = undefined;
        // The step shown meanwhile, unless its picture came in the meantime.
        const next = this.waiting;
        this.waiting = undefined;
        if (next !== undefined && !this.made.has(next.result)) this.ask(next);
      });
  }

  private keep(picture: OverlayPicture): void {
    this.made.set(picture.result, picture);
    this.latest = picture;
    const keep = Math.max(1, this.deps.keep ?? KEEP);
    for (const [result, old] of this.made) {
      if (this.made.size <= keep) break;
      close(old.image);
      this.made.delete(result);
    }
  }
}

function close(image: CanvasImageSource): void {
  if (typeof ImageBitmap !== 'undefined' && image instanceof ImageBitmap) image.close();
}
