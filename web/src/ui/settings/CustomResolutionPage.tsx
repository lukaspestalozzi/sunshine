/**
 * The Custom resolution page (SET-11, SET-12, UI-29): two slider entries whose values are drafts
 * until the page is left (UI-2). Leaving stores them, and only when they differ from the stored
 * ones, so that an unchanged visit recomputes nothing and a slider step never starts a computation
 * (C.6). The drafts live as long as the page, so a change of the window's size keeps them (UI-6).
 */
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { CUSTOM_CELL_PTS, CUSTOM_STEP_MINUTES } from '../../core/settings/schema';
import { useApp } from '../context';
import { PageFrame } from '../pages/PageFrame';
import { SliderEntry } from './entries';
import './settings.css';

export function CustomResolutionPage({ hidden }: { hidden: boolean }) {
  const app = useApp();
  const { settings, navigation } = app;
  const [cell, setCell] = useState(() => settings.peek().customCellPt);
  const [step, setStep] = useState(() => settings.peek().customStepMin);
  // Read on leaving, which may come before the next render.
  const drafts = useRef({ cell, step });
  const changeCell = (v: number) => {
    drafts.current = { ...drafts.current, cell: v };
    setCell(v);
  };
  const changeStep = (v: number) => {
    drafts.current = { ...drafts.current, step: v };
    setStep(v);
  };

  useLayoutEffect(
    () =>
      navigation.onLeave('custom-resolution', () => {
        const stored = settings.peek();
        const { cell: customCellPt, step: customStepMin } = drafts.current;
        if (customCellPt !== stored.customCellPt || customStepMin !== stored.customStepMin) {
          app.changeSettings({ customCellPt, customStepMin });
        }
      }),
    [app, navigation, settings],
  );

  return (
    <PageFrame
      id="custom-resolution-page"
      backId="custom-resolution-back"
      title="Custom resolution"
      titleId="custom-resolution-title"
      hidden={hidden}
    >
      <div class="settings">
        <SliderEntry
          testId="custom-sun-shade-cell"
          valueTestId="custom-sun-shade-cell-value"
          label="Sun & shade cell"
          stops={CUSTOM_CELL_PTS}
          value={cell}
          text={(v) => `${v} pt`}
          onInput={changeCell}
          onCommit={changeCell}
        />
        <SliderEntry
          testId="custom-sun-shade-step"
          valueTestId="custom-sun-shade-step-value"
          label="Sun & shade step"
          stops={CUSTOM_STEP_MINUTES}
          value={step}
          text={(v) => `${v} min`}
          onInput={changeStep}
          onCommit={changeStep}
        />
      </div>
    </PageFrame>
  );
}
