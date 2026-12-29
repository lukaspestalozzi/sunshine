import { batch, useSignal } from '@preact/signals';
import { useLayoutEffect } from 'preact/hooks';
import type { Trail } from '../platform/port';
import { CELL_SIZES, settings, TIME_STEPS } from '../state/settings';
import { Page } from './Page';
import { Slider } from './Slider';
import { texts } from './texts';

/** The page `Custom resolution` (OVL-9). Its values count from the moment when the user leaves it (CFG-1). */
export function CustomResolution({ trail }: { trail: Trail }) {
  const isOpen = trail.steps.value.includes('customResolution');
  const cell = useSignal(settings.customCell.peek());
  const step = useSignal(settings.customStep.peek());
  useLayoutEffect(() => {
    if (!isOpen) return;
    [cell.value, step.value] = [settings.customCell.peek(), settings.customStep.peek()];
    return () =>
      batch(() => {
        settings.customCell.value = cell.peek();
        settings.customStep.value = step.peek();
      });
  }, [isOpen, cell, step]);
  return (
    <Page step="customResolution" title={texts.customResolution} trail={trail}>
      <Slider
        name={texts.cellSize}
        values={CELL_SIZES}
        value={cell.value}
        text={texts.points}
        onChange={(size) => {
          cell.value = size;
        }}
      />
      <Slider
        name={texts.timeStep}
        values={TIME_STEPS}
        value={step.value}
        text={texts.minutes}
        onChange={(minutes) => {
          step.value = minutes;
        }}
      />
    </Page>
  );
}
