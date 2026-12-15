// The single-choice dialog of a setting's entry (CFG-1; D4.11): a `role="radiogroup"` of `role="radio"`
// buttons with `aria-checked` (D8), one per value of the setting that `choice` names, in the order of
// CFG-1, the current value marked. Choosing an option sets the setting and closes the dialog; `Cancel`,
// Escape, the browser's back and a tap outside close it and change nothing.

import { signal } from '@preact/signals';
import type { JSX } from 'preact';
import { ENTRY_LABELS, label, SETTING_OPTIONS, type Settings } from '../../data/settings-format.ts';
import { choiceOptionTestId, useApp } from '../look/context.ts';
import { Dialog } from '../look/controls.tsx';

/** The settings whose entry opens the dialog. */
export type ChoiceSetting = 'coordinates' | 'startAt' | 'shadeResolution' | 'reuseSearches';

/** The setting whose choices the dialog shows; the entry sets it before it opens the dialog. */
export const choice = signal<ChoiceSetting>('coordinates');

/** The mark of an option: a ring, filled with Ink where the option is the setting's value. */
function mark(on: boolean): Record<string, string> {
  return {
    flex: 'none',
    width: '1.25rem',
    height: '1.25rem',
    boxSizing: 'border-box',
    borderRadius: '50%',
    border: '0.125rem solid var(--c-ink)',
    background: on ? 'radial-gradient(circle, var(--c-ink) 45%, transparent 50%)' : 'transparent',
  };
}

export function ChoiceDialog(): JSX.Element {
  const { router, settings } = useApp();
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
              class="switch"
              onClick={() => {
                settings.set(key, option);
                router.closeDialog();
              }}
            >
              <span class="switch-label">{text}</span>
              <span aria-hidden="true" style={mark(option === current)} />
            </button>
          );
        })}
      </div>
    </Dialog>
  );
}
