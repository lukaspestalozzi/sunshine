import type { Signal } from '@preact/signals';
import { Dialog } from './Dialog';
import { texts } from './texts';

interface ValuesProps<T extends string> {
  readonly title: string;
  readonly values: readonly T[];
  readonly setting: Signal<T>;
  /** What stands under a value. */
  readonly example?: (value: T) => string;
  /** What a choice does besides, also of the value that was chosen before. */
  readonly onChoose?: (value: T) => void;
}

/** The values of a setting, with the chosen one marked. A tap on a value chooses it. */
export function Values<T extends string>({ title, values, setting, example, onChoose }: ValuesProps<T>) {
  const move = (event: KeyboardEvent) => {
    const by = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (!by) return;
    const options = [...(event.currentTarget as HTMLElement).children] as HTMLElement[];
    options.at((options.indexOf(event.target as HTMLElement) + by) % options.length)?.focus();
    event.preventDefault();
  };
  return (
    <div role="radiogroup" aria-label={title} onKeyDown={move}>
      {values.map((value) => (
        <button
          key={value}
          type="button"
          class="row"
          role="radio"
          aria-checked={value === setting.value}
          autofocus={value === setting.value}
          onClick={() => {
            setting.value = value;
            onChoose?.(value);
          }}
        >
          <span class="ring" />
          <span>
            {value}
            {example && <small>{example(value)}</small>}
          </span>
        </button>
      ))}
    </div>
  );
}

interface ChoiceProps<T extends string> extends ValuesProps<T> {
  readonly back: () => void;
}

/** The dialog with the values of a setting (CFG-1). A choice closes it; every other way out changes nothing. */
export function Choice<T extends string>({ onChoose, back, ...values }: ChoiceProps<T>) {
  const choose = (value: T) => {
    onChoose?.(value);
    back();
  };
  return (
    <Dialog title={values.title} class="choice" back={back}>
      <Values {...values} onChoose={choose} />
      <div class="answers">
        <button type="button" onClick={back}>
          {texts.cancel}
        </button>
      </div>
    </Dialog>
  );
}
