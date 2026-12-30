import { useSignal } from '@preact/signals';
import { useLayoutEffect, useRef } from 'preact/hooks';
import { addDays, type CalendarDate, type Day, isSameDate, MONTHS, WEEKDAYS, weekdayOf } from '../core/time';
import { FIRST_DATE, LAST_DATE, selectDate } from '../state/time';
import { Dialog } from './Dialog';
import { Icon } from './Icon';
import { isOfBrowser } from './keys';
import { texts } from './texts';

interface DateDialogProps {
  readonly day: Day;
  readonly today: CalendarDate;
  readonly back: () => void;
}

const YEARS = Array.from({ length: LAST_DATE.year - FIRST_DATE.year + 1 }, (_, i) => FIRST_DATE.year + i);
type Month = Omit<CalendarDate, 'day'>;
const isSameMonth = (a: Month, b: Month) => a.year === b.year && a.month === b.month;

/** 31 days after its 1st it is the 1st again, or as much later as the month is shorter. */
const daysIn = (month: Month) => 32 - addDays({ ...month, day: 1 }, 31).day;

/** How many days each key moves by. */
const DAYS: Readonly<Record<string, number>> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };

/** The website's own dialog for the date (INFO-4, DESIGN.md). */
export function DateDialog({ day, today, back }: DateDialogProps) {
  const chosen = useSignal(day.date);
  const { year, month } = chosen.value;
  const shown = useSignal<Month>({ year, month });
  const table = useRef<HTMLTableElement>(null);
  const isMoving = useRef(false);

  /** Another month takes the chosen day along, or its last day where it is shorter, so that `OK` always has a day of it. */
  const showMonth = (next: Month) => {
    shown.value = next;
    chosen.value = { ...next, day: Math.min(chosen.value.day, daysIn(next)) };
  };
  /** What an arrow has changed, for a screen reader. The lists say their value themselves. */
  const said = useSignal('');
  const show = (months: number) => {
    const count = shown.value.year * 12 + shown.value.month - 1 + months;
    const next = { year: Math.floor(count / 12), month: (count % 12) + 1 };
    // At the first and the last month the arrow stays, so that it keeps the focus, and does nothing.
    if (next.year < FIRST_DATE.year || next.year > LAST_DATE.year) return;
    showMonth(next);
    said.value = `${MONTHS[next.month - 1]} ${next.year}`;
  };
  const moveBy = (event: KeyboardEvent) => {
    const days = DAYS[event.key];
    if (!days || isOfBrowser(event)) return;
    event.preventDefault();
    const { date } = (event.target as HTMLElement).dataset;
    const next = addDays({ ...shown.value, day: Number(date) }, days);
    if (next.year < FIRST_DATE.year || next.year > LAST_DATE.year) return;
    chosen.value = next;
    shown.value = { year: next.year, month: next.month };
    isMoving.current = true;
  };
  // The focus goes along with the day that the keys choose.
  useLayoutEffect(() => {
    if (isMoving.current) table.current?.querySelector<HTMLElement>('[aria-pressed=true]')?.focus();
    isMoving.current = false;
  });

  const first: CalendarDate = { ...shown.value, day: 1 };
  const count = daysIn(shown.value);
  const cells: (CalendarDate | null)[] = Array.from({ length: weekdayOf(first) }, () => null);
  for (let one = 1; one <= count; one++) cells.push({ ...first, day: one });
  const weeks = Array.from({ length: Math.ceil(cells.length / 7) }, (_, week) =>
    WEEKDAYS.map((name, i) => ({ name, date: cells[week * 7 + i] ?? null })),
  );
  return (
    <Dialog title={texts.date} class="date" back={back}>
      <div class="months">
        <button
          type="button"
          aria-label={texts.previousMonth}
          aria-disabled={isSameMonth(shown.value, FIRST_DATE)}
          onClick={() => show(-1)}
        >
          <Icon name="chevron_right" />
        </button>
        <span class="list">
          <select
            aria-label={texts.month}
            value={shown.value.month}
            onChange={({ currentTarget }) => showMonth({ ...shown.value, month: Number(currentTarget.value) })}
          >
            {MONTHS.map((name, i) => (
              <option key={name} value={i + 1}>
                {name}
              </option>
            ))}
          </select>
          <Icon name="chevron_right" />
        </span>
        <span class="list">
          <select
            aria-label={texts.year}
            value={shown.value.year}
            onChange={({ currentTarget }) => showMonth({ ...shown.value, year: Number(currentTarget.value) })}
          >
            {YEARS.map((one) => (
              <option key={one} value={one}>
                {one}
              </option>
            ))}
          </select>
          <Icon name="chevron_right" />
        </span>
        <button
          type="button"
          aria-label={texts.nextMonth}
          aria-disabled={isSameMonth(shown.value, LAST_DATE)}
          onClick={() => show(1)}
        >
          <Icon name="chevron_right" />
        </button>
      </div>
      <p class="quiet" role="status">
        {said}
      </p>
      <table ref={table} onKeyDown={moveBy}>
        <thead>
          <tr>
            {WEEKDAYS.map((name) => (
              <th key={name} scope="col">
                {name.slice(0, 2)}
                <span>{name.slice(2)}</span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {weeks.map((week, i) => (
            <tr key={i}>
              {week.map(({ name, date }) => (
                <td key={name}>
                  {date && (
                    <button
                      type="button"
                      data-date={date.day}
                      aria-label={`${name} ${date.day} ${MONTHS[date.month - 1]} ${date.year}`}
                      aria-pressed={isSameDate(date, chosen.value)}
                      aria-current={isSameDate(date, today) ? 'date' : undefined}
                      // Tab reaches one day: the chosen one.
                      tabIndex={isSameDate(date, chosen.value) ? 0 : -1}
                      autofocus={isSameDate(date, day.date)}
                      onClick={() => {
                        chosen.value = date;
                      }}
                    >
                      <span>{date.day}</span>
                    </button>
                  )}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <div class="answers">
        <button type="button" onClick={back}>
          {texts.cancel}
        </button>
        <button
          type="button"
          onClick={() => {
            selectDate(day, chosen.value);
            back();
          }}
        >
          {texts.ok}
        </button>
      </div>
    </Dialog>
  );
}
