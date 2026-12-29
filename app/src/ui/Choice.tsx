import type { Signal } from '@preact/signals';
import { Dialog } from './Dialog';
import { texts } from './texts';

interface ChoiceProps<T extends string> {
  readonly title: string;
  readonly values: readonly T[];
  readonly setting: Signal<T>;
  /** What stands under a value. */
  readonly example?: (value: T) => string;
  /** What a choice does besides, also of the value that was chosen before. */
  readonly onChoose?: (value: T) => void;
  readonly back: () => void;
}

/** The dialog with the values of a setting (CFG-1). A tap on a value chooses it; every other way out changes nothing. */
export function Choice<T extends string>({ title, values, setting, example, onChoose, back }: ChoiceProps<T>) {
  const move = (event: KeyboardEvent) => {
    const by = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (!by) return;
    const options = [...(event.currentTarget as HTMLElement).children] as HTMLElement[];
    options.at((options.indexOf(event.target as HTMLElement) + by) % options.length)?.focus();
    event.preventDefault();
  };
  return (
    <Dialog title={title} class="choice" back={back}>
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
              back();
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
      <div class="answers">
        <button type="button" onClick={back}>
          {texts.cancel}
        </button>
      </div>
    </Dialog>
  );
}
