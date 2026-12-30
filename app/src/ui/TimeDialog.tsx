import { type Signal, useSignal } from '@preact/signals';
import { useId } from 'preact/hooks';
import { clockMinutes, type Day } from '../core/time';
import { selectClock, selectedTime } from '../state/time';
import { Dialog } from './Dialog';
import { Icon } from './Icon';
import { isOfBrowser } from './keys';
import { texts } from './texts';

const two = (value: number) => String(value).padStart(2, '0');
/** What a field says, or null where a clock doesn't show that. */
const valueOf = (text: string, count: number) => (/^\d{1,2}$/.test(text) && Number(text) < count ? Number(text) : null);

/** The website's own dialog for the time, by a clock of 24 hours (INFO-4, DESIGN.md). */
export function TimeDialog({ day, back }: { day: Day; back: () => void }) {
  const minutes = clockMinutes(day, selectedTime.peek());
  const hour = useSignal(two(Math.floor(minutes / 60)));
  const minute = useSignal(two(minutes % 60));
  /** What an arrow has changed, for a screen reader. */
  const said = useSignal('');
  const say = () => {
    said.value = `${hour.value}:${minute.value}`;
  };
  const [hours, rest] = [valueOf(hour.value, 24), valueOf(minute.value, 60)];
  const time = hours === null || rest === null ? null : hours * 60 + rest;
  const confirm = (event: Event) => {
    event.preventDefault();
    if (time === null) return;
    selectClock(day, time);
    back();
  };
  return (
    <Dialog title={texts.time} class="time-dialog" back={back}>
      <form onSubmit={confirm} noValidate>
        <div class="clock">
          <Field name={texts.hour} text={hour} count={24} say={say} />
          <span>:</span>
          <Field name={texts.minute} text={minute} count={60} say={say} />
        </div>
        <span class="quiet" role="status">
          {said}
        </span>
        {/* The line has its room from the start, so that nothing moves when it comes. */}
        <p>
          <span aria-hidden="true">{texts.wholeClock}</span>
          <span role="status">{time === null && texts.wholeClock}</span>
        </p>
        <div class="answers">
          <button type="button" onClick={back}>
            {texts.cancel}
          </button>
          <button type="submit" disabled={time === null}>
            {texts.ok}
          </button>
        </div>
      </form>
    </Dialog>
  );
}

interface FieldProps {
  readonly name: string;
  readonly text: Signal<string>;
  readonly count: number;
  /** Called after an arrow has changed the number. */
  readonly say: () => void;
}

/** A number of the clock, to type or to change by one. After the last one comes the first. */
function Field({ name, text, count, say }: FieldProps) {
  const id = useId();
  const value = valueOf(text.value, count);
  const change = (by: number) => {
    text.value = two(((value ?? 0) + by + count) % count);
    say();
  };
  const press = (event: KeyboardEvent) => {
    const by = { ArrowUp: 1, ArrowDown: -1 }[event.key];
    if (!by || isOfBrowser(event)) return;
    event.preventDefault();
    change(by);
  };
  return (
    <span class="field">
      <button type="button" aria-label={texts.increase(name)} aria-controls={id} onClick={() => change(1)}>
        <Icon name="chevron_right" />
      </button>
      <input
        id={id}
        type="text"
        inputMode="numeric"
        maxLength={2}
        autocomplete="off"
        aria-label={name}
        aria-invalid={value === null}
        // On a phone, the focus would bring up the keyboard.
        autofocus={name === texts.hour && matchMedia('(pointer: fine)').matches}
        value={text}
        onFocus={({ currentTarget }) => currentTarget.select()}
        onInput={({ currentTarget }) => {
          text.value = currentTarget.value;
        }}
        onBlur={() => {
          if (value !== null) text.value = two(value);
        }}
        onKeyDown={press}
      />
      <button type="button" aria-label={texts.decrease(name)} aria-controls={id} onClick={() => change(-1)}>
        <Icon name="chevron_right" />
      </button>
    </span>
  );
}
