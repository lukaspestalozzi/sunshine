/**
 * The panel's date/time row (TIME-2, TIME-3, UI-18): the date chip, the time chip and `Now`, and the
 * dialogs that the chips open (TIME-5, TIME-7). The dialogs are native modal `<dialog>`s (WEB-11,
 * UI-38): `Cancel`, `OK`, Escape and a tap on the backdrop close them with the dialog's own
 * `close()`, which gives the focus back to the chip that opened them; the row unmounts a dialog only
 * once it has closed.
 *
 * The clock dialog's field is a 24-hour text field `HH:MM`, not `<input type="time">`, which shows a
 * 12-hour clock in 12-hour locales (architecture §11 D1); a text that is no time shows an inline
 * error under it (UI-43, D59).
 */
import { useSignal } from '@preact/signals';
import type { ComponentChildren } from 'preact';
import { useLayoutEffect, useRef } from 'preact/hooks';
import type { CalendarDate } from '../../core/time';
import { clockText, dateChipText, isoDate, parseIsoDate, timeChipText } from '../../core/time';
import { useApp } from '../context';
import { closeOnBackdropClick } from '../dialogs/backdrop';
import { CLOCK_ERROR_TEXT, clockOk } from './clock-dialog';

interface DialogProps {
  readonly id: string;
  readonly label: string;
  /** The dialog has closed, by `OK` or otherwise. */
  readonly onClosed: () => void;
  /** Returns false to keep the dialog open (a value that is no date or time). */
  readonly onOk: () => boolean;
  readonly children: ComponentChildren;
}

/** A modal native dialog with `Cancel` and `OK`; every other way of closing it is `Cancel`. */
function Dialog({ id, label, onClosed, onOk, children }: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const dialog = ref.current;
    if (dialog === null) return;
    if (!dialog.open) dialog.showModal();
    return () => {
      if (dialog.open) dialog.close();
    };
  }, []);
  const close = () => ref.current?.close();
  return (
    <dialog
      ref={ref}
      class="time-dialog"
      data-testid={id}
      aria-label={label}
      onClose={onClosed}
      onClick={closeOnBackdropClick}
    >
      <form
        method="dialog"
        class="dialog-form"
        onSubmit={(event) => {
          event.preventDefault();
          if (onOk()) close();
        }}
      >
        {children}
        <div class="dialog-actions">
          <button type="button" class="text-button" data-testid={`${id}-cancel`} onClick={close}>
            Cancel
          </button>
          <button type="submit" class="text-button" data-testid={`${id}-ok`}>
            OK
          </button>
        </div>
      </form>
    </dialog>
  );
}

function DateDialog({ initial, onClosed }: { initial: CalendarDate; onClosed: () => void }) {
  const { time } = useApp();
  const value = useSignal(isoDate(initial));
  return (
    <Dialog
      id="date-dialog"
      label="Choose the date"
      onClosed={onClosed}
      onOk={() => {
        const date = parseIsoDate(value.peek());
        if (date === undefined) return false;
        time.selectDate(date);
        return true;
      }}
    >
      <input
        type="date"
        class="dialog-field"
        data-testid="date-dialog-field"
        aria-label="Date"
        // TIME-5: at least 1 January 2000 to 31 December 2100.
        min="1900-01-01"
        max="2199-12-31"
        required
        autofocus
        value={value.value}
        onInput={(event) => (value.value = event.currentTarget.value)}
      />
    </Dialog>
  );
}

const CLOCK_ERROR_ID = 'time-dialog-error';

function ClockDialog({ initial, onClosed }: { initial: string; onClosed: () => void }) {
  const { time } = useApp();
  const value = useSignal(initial);
  const invalid = useSignal(false);
  const field = useRef<HTMLInputElement>(null);
  return (
    <Dialog
      id="time-dialog"
      label="Choose the time"
      onClosed={onClosed}
      onOk={() => {
        const ok = clockOk(value.peek(), initial);
        if (ok.kind === 'invalid') {
          invalid.value = true;
          // The field keeps the focus, so that a screen reader reads the error with it.
          field.current?.focus();
          return false;
        }
        // TIME-7: `OK` without a change keeps the selected instant, also a second occurrence.
        if (ok.kind === 'set') time.selectClock(ok.hour, ok.minute);
        return true;
      }}
    >
      <input
        ref={field}
        type="text"
        class="dialog-field"
        data-testid="time-dialog-field"
        aria-label="Time, 24-hour clock, HH:MM"
        inputMode="numeric"
        autoComplete="off"
        maxLength={5}
        aria-invalid={invalid.value}
        aria-describedby={invalid.value ? CLOCK_ERROR_ID : undefined}
        autofocus
        value={value.value}
        onInput={(event) => {
          value.value = event.currentTarget.value;
          invalid.value = false;
        }}
      />
      {invalid.value && (
        <p id={CLOCK_ERROR_ID} class="dialog-error">
          {CLOCK_ERROR_TEXT}
        </p>
      )}
    </Dialog>
  );
}

export function DateTimeRow() {
  const { time } = useApp();
  const dialog = useSignal<'date' | 'time' | null>(null);
  const selected = time.selected.value;
  const close = () => (dialog.value = null);
  return (
    <div class="datetime-row">
      <button type="button" class="chip" data-testid="date-button" onClick={() => (dialog.value = 'date')}>
        {dateChipText(time.zone, selected, time.now())}
      </button>
      <button type="button" class="chip" data-testid="selected-time" onClick={() => (dialog.value = 'time')}>
        {timeChipText(time.zone, selected)}
      </button>
      <button type="button" class="now-button" data-testid="now-button" onClick={() => time.returnToNow()}>
        Now
      </button>
      {dialog.value === 'date' && <DateDialog initial={time.date.peek()} onClosed={close} />}
      {dialog.value === 'time' && <ClockDialog initial={clockText(time.zone, time.selected.peek())} onClosed={close} />}
    </div>
  );
}
