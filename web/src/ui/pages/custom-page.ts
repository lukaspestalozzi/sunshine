// The Custom resolution page (SET-11, SET-12, UI-29): two sliders whose values are stored and take
// effect when the page is left; the values being edited are kept while the page is open (UI-6).

import type { App } from '../../app/app';
import { CELL_VALUES, STEP_VALUES } from '../../app/settings';
import { pageFrame, sliderEntry } from './common';

export class CustomPage {
  readonly el: HTMLDivElement;
  private draft = { cell: 2, step: 5 };
  private readonly cell;
  private readonly step;

  constructor(
    private readonly app: App,
    onBack: () => void,
  ) {
    const f = pageFrame('custom-resolution-page', 'custom-resolution-back', 'custom-resolution-title', 'Custom resolution', onBack);
    this.el = f.root;
    this.cell = sliderEntry(
      'Sun & shade cell',
      'custom-sun-shade-cell',
      'custom-sun-shade-cell-value',
      CELL_VALUES.map((v) => `${v} pt`),
      (i) => (this.draft.cell = CELL_VALUES[i]),
      (i) => (this.draft.cell = CELL_VALUES[i]),
      false,
    );
    this.step = sliderEntry(
      'Sun & shade step',
      'custom-sun-shade-step',
      'custom-sun-shade-step-value',
      STEP_VALUES.map((v) => `${v} min`),
      (i) => (this.draft.step = STEP_VALUES[i]),
      (i) => (this.draft.step = STEP_VALUES[i]),
      false,
    );
    this.step.root.style.marginTop = '16px';
    f.inner.append(this.cell.root, this.step.root);
  }

  /** The page opens with the stored values. */
  shown(): void {
    const s = this.app.s;
    this.draft = { cell: s.customCell, step: s.customStep };
    this.cell.set(CELL_VALUES.indexOf(this.draft.cell));
    this.step.set(STEP_VALUES.indexOf(this.draft.step));
  }

  /** Leaving the page stores the values when they changed (SET-12). */
  leave(): void {
    const s = this.app.s;
    if (this.draft.cell !== s.customCell || this.draft.step !== s.customStep) {
      this.app.settings.update({ customCell: this.draft.cell, customStep: this.draft.step });
    }
  }
}
