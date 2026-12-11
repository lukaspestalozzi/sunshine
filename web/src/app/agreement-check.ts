/**
 * DEBUG-7's agreement check: while the switch is on, every shown `Sun & shade` step is checked one
 * time once it has stopped changing (it is the selected time's over the visible area, the notice
 * gone), at least 50 of its cells at random over its area against the point tracer, in the
 * background. A check whose step is no longer shown, or that the switch stops, is abandoned and
 * never reported. Environment-free: `run` compares the cells (on engine worker B in the app).
 */
import { effect, signal } from '@preact/signals';
import type { ReadonlySignal } from '@preact/signals';
import type { CellToCheck, CheckOutcome } from '../core/overlay/agreement';
import { sampleChecks } from '../core/overlay/check';
import type { StepResult } from '../core/overlay/day';
import { LayoutCache } from '../core/overlay/image';
import type { SunDirection } from '../core/sunshine/state';
import type { OverlayState } from '../services/overlay/day-manager';

/** DEBUG-7: at least 50 cells; a few more, as some may have no profile (HOR-8). */
export const CHECKED_CELLS = 64;

/** The line's state (core/text's texts): none (`Agreement –`), checking (`Agreement …`), or the outcome. */
export type AgreementLine =
  { readonly kind: 'none' } | { readonly kind: 'checking' } | ({ readonly kind: 'done' } & CheckOutcome);

export interface AgreementCheckDeps {
  /** The `Agreement check` switch (DEBUG-1). */
  readonly enabled: ReadonlySignal<boolean>;
  readonly state: ReadonlySignal<OverlayState>;
  /** The sun of a layer's area centre at the step (SHADE-2). */
  sun(at: number, lat: number, lon: number): SunDirection;
  /** Compares the cells; undefined when it failed or `signal` stopped it. */
  run(cells: readonly CellToCheck[], signal: AbortSignal): Promise<CheckOutcome | undefined>;
}

export interface AgreementCheck {
  readonly line: ReadonlySignal<AgreementLine>;
  dispose(): void;
}

export function createAgreementCheck(deps: AgreementCheckDeps): AgreementCheck {
  const line = signal<AgreementLine>({ kind: 'none' });
  const layouts = new LayoutCache(8);
  let checked = new WeakSet<StepResult>();
  let running: { readonly result: StepResult; readonly controller: AbortController } | undefined;

  const abandon = () => {
    running?.controller.abort();
    // Not checked after all: shown again, it is checked then.
    if (running !== undefined) checked.delete(running.result);
    running = undefined;
    line.value = { kind: 'none' };
  };

  const stop = effect(() => {
    const enabled = deps.enabled.value;
    const state = deps.state.value;
    if (!enabled) {
      if (running !== undefined || line.peek().kind !== 'none') abandon();
      // Switched on again, the shown step is checked again at once.
      checked = new WeakSet();
      return;
    }
    const shown = state.shown;
    if (running !== undefined && running.result !== shown?.result) abandon();
    if (shown === undefined || state.notice !== undefined || checked.has(shown.result) || running !== undefined) return;
    const result = shown.result;
    checked.add(result);
    const cells = sampleChecks(result, shown.day.area, CHECKED_CELLS, result.at, layouts).map((c) => {
      const layer = result.layers[c.layer] as StepResult['layers'][number];
      return { lat: c.lat, lon: c.lon, state: c.state, sun: deps.sun(result.at, layer.view.lat, layer.view.lon) };
    });
    const job = { result, controller: new AbortController() };
    running = job;
    line.value = { kind: 'checking' };
    void deps.run(cells, job.controller.signal).then((outcome) => {
      if (running !== job) return;
      running = undefined;
      line.value = outcome === undefined ? { kind: 'none' } : { kind: 'done', ...outcome };
    });
  });

  return {
    line,
    dispose() {
      stop();
      running?.controller.abort();
      running = undefined;
    },
  };
}
