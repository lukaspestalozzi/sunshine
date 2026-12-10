/**
 * The panel's date/time row (TIME-2, TIME-3, UI-18): the date chip, the time chip and `Now`, and the
 * dialogs that the chips open (TIME-5, TIME-7). The dialogs are native `<dialog>`s (WEB-11, UI-38):
 * Escape and a tap outside close them as `Cancel` does.
 *
 * The clock dialog's field is a 24-hour text field `HH:MM`, not `<input type="time">`, which shows a
 * 12-hour clock in 12-hour locales (architecture §11 D1).
 */
import { useSignal } from '@preact/signals';
import type { JSX } from 'preact';
import type { CalendarDate } from '../../core/time';
import { clockText, dateChipText, isoDate, parseIsoDate, timeChipText } from '../../core/time';
import { useApp } from '../context';

/** `HH:MM` of the 24-hour clock, or undefined. */
export function parseClock(text: string): { hour: number; minute: number } | undefined {
  const m = /^\s*(\d{1,2}):(\d{2})\s*$/.exec(text);
  if (m === null) return undefined;
  const hour = Number(m[1]);
  const minute = Number(m[2]);
  return hour <= 23 && minute <= 59 ? { hour, minute } : undefined;
}

interface DialogProps {
  readonly id: string;
  readonly label: string;
  readonly onCancel: () => void;
  /** Returns false to keep the dialog open (a value that is no date or time). */
  readonly onOk: () => boolean;
  readonly children: JSX.Element;
}

/** A modal native dialog with `Cancel` and `OK`; every other way of closing it is `Cancel`. */
function Dialog({ id, label, onCancel, onOk, children }: DialogProps) {
  const open = (el: HTMLDialogElement | null) => {
    if (el !== null && !el.open) el.showModal();
  };
  const outside = (event: MouseEvent) => {
    const dialog = event.currentTarget as HTMLDialogElement;
    if (event.target !== dialog) return;
    const r = dialog.getBoundingClientRect();
    const inside =
      event.clientX >= r.left && event.clientX <= r.right && event.clientY >= r.top && event.clientY <= r.bottom;
    if (!inside) dialog.close();
  };
  return (
    <dialog class="time-dialog" data-testid={id} aria-label={label} ref={open} onClose={onCancel} onClick={outside}>
      <form
        method="dialog"
        class="dialog-form"
        onSubmit={(event) => {
          event.preventDefault();
          if (onOk()) onCancel();
        }}
      >
        {children}
        <div class="dialog-actions">
          <button type="button" class="text-button" data-testid={`${id}-cancel`} onClick={onCancel}>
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

function DateDialog({ initial, onClose }: { initial: CalendarDate; onClose: () => void }) {
  const { time } = useApp();
  const value = useSignal(isoDate(initial));
  return (
    <Dialog
      id="date-dialog"
      label="Choose the date"
      onCancel={onClose}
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

function ClockDialog({ initial, onClose }: { initial: string; onClose: () => void }) {
  const { time } = useApp();
  const value = useSignal(initial);
  const invalid = useSignal(false);
  return (
    <Dialog
      id="time-dialog"
      label="Choose the time"
      onCancel={onClose}
      onOk={() => {
        const text = value.peek();
        // TIME-7: `OK` without a change keeps the selected instant, also a second occurrence.
        if (text.trim() === initial) return true;
        const clock = parseClock(text);
        if (clock === undefined) {
          invalid.value = true;
          return false;
        }
        time.selectClock(clock.hour, clock.minute);
        return true;
      }}
    >
      <input
        type="text"
        class="dialog-field"
        data-testid="time-dialog-field"
        aria-label="Time, 24-hour clock, HH:MM"
        inputMode="numeric"
        autoComplete="off"
        maxLength={5}
        aria-invalid={invalid.value}
        autofocus
        value={value.value}
        onInput={(event) => {
          value.value = event.currentTarget.value;
          invalid.value = false;
        }}
      />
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
      {dialog.value === 'date' && <DateDialog initial={time.date.peek()} onClose={close} />}
      {dialog.value === 'time' && <ClockDialog initial={clockText(time.zone, time.selected.peek())} onClose={close} />}
    </div>
  );
}
