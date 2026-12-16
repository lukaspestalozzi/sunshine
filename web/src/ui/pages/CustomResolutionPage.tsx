// The `Custom resolution` page: the two sliders of the cell size and of the time step (OVL-9, CFG-1;
// D4.11). The sliders change a draft that starts at the stored values; the draft becomes the setting
// when the page is left, by its back arrow, the browser's back or Escape (CFG-1: `Custom resolution`
// takes effect when its page is left), and is saved then (STATE-4).

import type { JSX } from 'preact';
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { ENTRY_LABELS, label, SETTING_OPTIONS, type Settings } from '../../data/settings-format.ts';
import { useApp } from '../look/context.ts';
import { Page, Slider } from '../look/controls.tsx';

type Cell = Settings['customCellPt'];
type Step = Settings['customStepMin'];

export function CustomResolutionPage(): JSX.Element {
  const { router, settings } = useApp();
  const [cell, setCell] = useState<Cell>(() => settings.values.value.customCellPt);
  const [step, setStep] = useState<Step>(() => settings.values.value.customStepMin);
  // The draft as the leaving reads it: the latest values, whatever has been rendered.
  const draft = useRef<{ cell: Cell; step: Step }>({ cell, step });

  useLayoutEffect(() => {
    let done = false;
    const apply = (): void => {
      if (done) return;
      done = true;
      settings.set('customCellPt', draft.current.cell);
      settings.set('customStepMin', draft.current.step);
    };
    const stop = router.onLeave('custom-resolution', apply);
    return () => {
      stop();
      // The page goes only when it is left; the router tells that first, so this only makes sure.
      apply();
    };
  }, []);

  const changeCell = (v: number): void => {
    draft.current = { ...draft.current, cell: v as Cell };
    setCell(v as Cell);
  };
  const changeStep = (v: number): void => {
    draft.current = { ...draft.current, step: v as Step };
    setStep(v as Step);
  };

  return (
    <Page
      testId="custom-resolution-page"
      backTestId="custom-resolution-back"
      titleTestId="custom-resolution-title"
      title="Custom resolution"
    >
      <Slider
        testId="custom-sun-shade-cell"
        valueTestId="custom-sun-shade-cell-value"
        label={ENTRY_LABELS.customCellPt}
        values={SETTING_OPTIONS.customCellPt}
        value={cell}
        valueText={(v) => label('customCellPt', v as Cell)}
        onInput={changeCell}
        onCommit={changeCell}
      />
      <Slider
        testId="custom-sun-shade-step"
        valueTestId="custom-sun-shade-step-value"
        label={ENTRY_LABELS.customStepMin}
        values={SETTING_OPTIONS.customStepMin}
        value={step}
        valueText={(v) => label('customStepMin', v as Step)}
        onInput={changeStep}
        onCommit={changeStep}
      />
    </Page>
  );
}
