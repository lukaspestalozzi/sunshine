// The single-choice dialog of a setting's entry (CFG-1; D4.11). A stub of package 04: a
// `role="radiogroup"` of `role="radio"` buttons with `aria-checked` (D8), one per value of the
// setting that `choice` names; package 22 writes it.

import { signal } from '@preact/signals';
import type { JSX } from 'preact';
import { ENTRY_LABELS, label, SETTING_OPTIONS, type Settings } from '../../data/settings-format.ts';
import { choiceOptionTestId, useApp } from '../look/context.ts';
import { Dialog } from '../look/controls.tsx';

/** The settings whose entry opens the dialog. */
export type ChoiceSetting = 'coordinates' | 'startAt' | 'shadeResolution' | 'reuseSearches';

/** The setting whose choices the dialog shows; the entry sets it before it opens the dialog. */
export const choice = signal<ChoiceSetting>('coordinates');

export function ChoiceDialog(): JSX.Element {
  const { settings } = useApp();
  const key = choice.value;
  const current = settings.values.value[key];
  const options: readonly Settings[ChoiceSetting][] = SETTING_OPTIONS[key];
  return (
    <Dialog testId="choice-dialog" title={ENTRY_LABELS[key]} cancel={{ testId: 'choice-dialog-cancel' }}>
      <div role="radiogroup" aria-label={ENTRY_LABELS[key]}>
        {options.map((option) => {
          const text = label(key, option);
          return (
            // biome-ignore lint/a11y/useSemanticElements: D8's contract: the options are buttons with the role radio
            <button
              key={text}
              type="button"
              role="radio"
              aria-checked={option === current ? 'true' : 'false'}
              data-testid={choiceOptionTestId(text)}
            >
              {text}
            </button>
          );
        })}
      </div>
    </Dialog>
  );
}
