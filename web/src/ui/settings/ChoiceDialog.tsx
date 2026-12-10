/**
 * The choice dialog of a choice entry (SET-3, UI-28, WEB-11): a native modal `<dialog>` titled with
 * the entry's label, one radio row per option with the selected one marked, and `Cancel`. A tap on
 * an option applies it at once and closes the dialog; `Cancel`, Escape and a tap on the backdrop
 * close it and change nothing. With the keyboard, the arrow keys move the mark without applying it
 * (the browser fires clicks for them), and Enter or Space applies the marked option.
 */
import { useLayoutEffect, useRef } from 'preact/hooks';
import type { Choice } from './choices';
import { optionTestId } from './choices';

export interface ChoiceDialogProps {
  readonly choice: Choice;
  readonly selected: string;
  readonly onChoose: (option: string) => void;
  /** The dialog has closed, chosen or not. */
  readonly onClosed: () => void;
}

const TITLE_ID = 'choice-dialog-title';

export function ChoiceDialog({ choice, selected, onChoose, onClosed }: ChoiceDialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const arrowMoved = useRef(false);

  useLayoutEffect(() => {
    const dialog = ref.current;
    if (dialog === null) return;
    if (!dialog.open) dialog.showModal();
    dialog.querySelector<HTMLInputElement>('input[type="radio"]:checked')?.focus();
    return () => {
      if (dialog.open) dialog.close();
    };
  }, []);

  const close = () => ref.current?.close();
  const choose = (option: string) => {
    onChoose(option);
    close();
  };

  return (
    <dialog
      ref={ref}
      class="choice-dialog"
      data-testid="choice-dialog"
      aria-labelledby={TITLE_ID}
      onClose={onClosed}
      onClick={(event) => {
        // A click on the dialog element itself outside its box is a click on the backdrop.
        const dialog = ref.current;
        if (dialog === null || event.target !== dialog) return;
        const r = dialog.getBoundingClientRect();
        const inside =
          event.clientX >= r.left && event.clientX <= r.right && event.clientY >= r.top && event.clientY <= r.bottom;
        if (!inside) close();
      }}
    >
      <h2 id={TITLE_ID} class="choice-dialog-title">
        {choice.label}
      </h2>
      <div
        class="choice-options"
        role="radiogroup"
        aria-labelledby={TITLE_ID}
        onKeyDown={(event) => {
          arrowMoved.current = event.key.startsWith('Arrow');
          if (event.key !== 'Enter') return;
          const target = event.target;
          if (target instanceof HTMLInputElement && target.type === 'radio') {
            event.preventDefault();
            choose(target.value);
          }
        }}
      >
        {choice.options.map((option) => (
          <label key={option} class="choice-option" data-testid={optionTestId(option)}>
            <input
              type="radio"
              name={`choice-${choice.name}`}
              value={option}
              checked={option === selected}
              onClick={() => {
                if (arrowMoved.current) {
                  arrowMoved.current = false;
                  return;
                }
                choose(option);
              }}
            />
            <span>{option}</span>
          </label>
        ))}
      </div>
      <div class="choice-actions">
        <button type="button" class="text-button" data-testid="choice-dialog-cancel" onClick={close}>
          Cancel
        </button>
      </div>
    </dialog>
  );
}
