import type { Signal } from '@preact/signals';
import { useId, useLayoutEffect, useRef } from 'preact/hooks';
import { texts } from './texts';

interface ChoiceProps<T extends string> {
  readonly title: string;
  readonly values: readonly T[];
  readonly setting: Signal<T>;
  /** What stands under a value. */
  readonly example?: (value: T) => string;
  readonly back: () => void;
}

/** The dialog with the values of a setting (CFG-1). A tap on a value chooses it; every other way out changes nothing. */
export function Choice<T extends string>({ title, values, setting, example, back }: ChoiceProps<T>) {
  const id = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const hasRing = document.activeElement?.matches(':focus-visible');
    dialog.current?.showModal();
    if (hasRing) return;
    // Safari shows a ring around the value that has the focus now, even after a tap.
    const value = document.activeElement as HTMLElement;
    value.blur();
    value.focus({ focusVisible: false });
  }, []);
  const move = (event: KeyboardEvent) => {
    const by = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (!by) return;
    const options = [...(event.currentTarget as HTMLElement).children] as HTMLElement[];
    options.at((options.indexOf(event.target as HTMLElement) + by) % options.length)?.focus();
    event.preventDefault();
  };
  return (
    <dialog
      ref={dialog}
      aria-labelledby={id}
      // Escape and Chrome's own way back close a dialog by themselves.
      onClose={back}
      onClick={({ target }) => target === dialog.current && back()}
    >
      <div class="choice">
        <h2 id={id}>{title}</h2>
        <div role="radiogroup" aria-labelledby={id} onKeyDown={move}>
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
        <button type="button" class="cancel" onClick={back}>
          {texts.cancel}
        </button>
      </div>
    </dialog>
  );
}
