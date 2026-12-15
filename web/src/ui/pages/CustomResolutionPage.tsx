// The `Custom resolution` page: the two sliders of the cell size and of the time step (OVL-9,
// CFG-1; D4.11). A stub of package 04; package 22 writes it.

import type { JSX } from 'preact';
import { ENTRY_LABELS, SETTING_OPTIONS } from '../../data/settings-format.ts';
import { useApp } from '../look/context.ts';
import { Page, Slider } from '../look/controls.tsx';

export function CustomResolutionPage(): JSX.Element {
  const { settings } = useApp();
  const values = settings.values.value;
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
        value={values.customCellPt}
        valueText={(v) => `${v} pt`}
        onCommit={() => {}}
      />
      <Slider
        testId="custom-sun-shade-step"
        valueTestId="custom-sun-shade-step-value"
        label={ENTRY_LABELS.customStepMin}
        values={SETTING_OPTIONS.customStepMin}
        value={values.customStepMin}
        valueText={(v) => `${v} min`}
        onCommit={() => {}}
      />
    </Page>
  );
}
