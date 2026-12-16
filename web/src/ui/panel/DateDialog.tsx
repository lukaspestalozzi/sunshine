// The date dialog: the website's own `<dialog>` with `OK` and `Cancel` (INFO-4, SITE-4; D4.11, D8
// decision 8). A heading with the month and year, buttons to the month before and after
// (`data-action="previous-month"` and `"next-month"`), a choice of the year, and the month's grid of day
// buttons (`data-date="YYYY-MM-DD"`); days outside the offered range, 2000-01-01 to 2100-12-31, are
// disabled. It opens at the selected date. `OK` sets the date picked and keeps the wall-clock time; any
// other way of closing it changes nothing. Readable states: `value` (the date picked), `min` and `max`.

import type { JSX } from 'preact';
import { useState } from 'preact/hooks';
import type { LocalDate } from '../../core/types.ts';
import { useApp } from '../look/context.ts';
import { Dialog } from '../look/controls.tsx';
import { Icon } from '../look/Icon.tsx';
import {
  addMonths,
  FIRST_DATE,
  isoDate,
  LAST_DATE,
  MONTH_NAMES,
  type Month,
  monthGrid,
  offered,
} from './panel-format.ts';

const WEEKDAYS = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'] as const;
const WEEKDAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'] as const;
const YEARS = Array.from({ length: LAST_DATE.y - FIRST_DATE.y + 1 }, (_, i) => FIRST_DATE.y + i);

const monthKey = (m: Month): number => m.y * 12 + m.m - 1;
const FIRST_MONTH = monthKey(FIRST_DATE);
const LAST_MONTH = monthKey(LAST_DATE);
const clampMonth = (m: Month): Month => {
  const k = Math.min(LAST_MONTH, Math.max(FIRST_MONTH, monthKey(m)));
  return { y: Math.floor(k / 12), m: (k % 12) + 1 };
};

function MonthButton(props: { action: 'previous-month' | 'next-month'; disabled: boolean; onClick(): void }) {
  const previous = props.action === 'previous-month';
  return (
    <button
      type="button"
      class="icon-btn"
      data-action={props.action}
      aria-label={previous ? 'Previous month' : 'Next month'}
      disabled={props.disabled}
      onClick={() => props.onClick()}
      style={{ background: 'var(--c-paper)', opacity: props.disabled ? 0.4 : 1 }}
    >
      <Icon name={previous ? 'chevron_left' : 'chevron_right'} />
    </button>
  );
}

export function DateDialog(): JSX.Element {
  const { router, selection } = useApp();
  const [picked, setPicked] = useState<LocalDate>(() => selection.date.peek());
  const [shown, setShown] = useState<Month>(() => clampMonth(selection.date.peek()));

  const ok = (): void => {
    const now = selection.date.peek();
    if (isoDate(picked) !== isoDate(now)) selection.setDate(picked);
    router.closeDialog();
  };
  const key = monthKey(shown);
  const turn = (n: number): void => setShown((m) => clampMonth(addMonths(m, n)));
  const pickedIso = isoDate(picked);

  return (
    <Dialog
      testId="date-dialog"
      title="Select date"
      ok={{ testId: 'date-dialog-ok', onClick: ok }}
      cancel={{ testId: 'date-dialog-cancel' }}
      states={{ value: pickedIso, min: isoDate(FIRST_DATE), max: isoDate(LAST_DATE) }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
        <MonthButton action="previous-month" disabled={key <= FIRST_MONTH} onClick={() => turn(-1)} />
        <h3 aria-live="polite" style={{ flex: '1 1 auto', textAlign: 'center', fontSize: 'var(--text-body)' }}>
          {`${MONTH_NAMES[shown.m - 1]} ${shown.y}`}
        </h3>
        <MonthButton action="next-month" disabled={key >= LAST_MONTH} onClick={() => turn(1)} />
      </div>
      <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem' }}>
        <span>Year</span>
        <select
          data-part="year"
          value={String(shown.y)}
          style={{ minHeight: 'var(--target)', padding: '0 0.75rem', borderRadius: '0.5rem' }}
          onChange={(event) =>
            setShown((m) => clampMonth({ y: Number((event.currentTarget as HTMLSelectElement).value), m: m.m }))
          }
        >
          {YEARS.map((y) => (
            <option key={y} value={String(y)}>
              {String(y)}
            </option>
          ))}
        </select>
      </label>
      <table
        aria-label={`${MONTH_NAMES[shown.m - 1]} ${shown.y}`}
        style={{ borderCollapse: 'collapse', tableLayout: 'fixed', width: 'calc(100% + 2rem)', margin: '0 -1rem' }}
      >
        <thead>
          <tr>
            {WEEKDAYS.map((w, i) => (
              <th
                key={w}
                scope="col"
                abbr={WEEKDAY_NAMES[i]}
                style={{ fontSize: 'var(--text-small)', color: 'var(--c-slate)' }}
              >
                {w}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {monthGrid(shown).map((week, w) => (
            <tr key={`week-${w}`}>
              {week.map((day, i) => {
                if (day === null) return <td key={`cell-${i}`} style={{ padding: 0, height: 'max(3rem, 48px)' }} />;
                const iso = isoDate(day);
                const selected = iso === pickedIso;
                return (
                  <td key={`cell-${i}`} style={{ padding: 0, height: 'max(3rem, 48px)', textAlign: 'center' }}>
                    <button
                      type="button"
                      data-date={iso}
                      aria-pressed={selected ? 'true' : 'false'}
                      disabled={!offered(day)}
                      onClick={() => setPicked(day)}
                      style={{
                        width: '100%',
                        minWidth: '48px',
                        height: 'max(3rem, 48px)',
                        padding: 0,
                        borderRadius: '1.5rem',
                        border: selected ? '0.125rem solid var(--c-ink)' : '0.125rem solid transparent',
                        background: selected ? 'var(--c-sun)' : 'var(--c-paper)',
                        color: 'var(--c-ink)',
                        fontWeight: selected ? 700 : 400,
                        fontVariantNumeric: 'tabular-nums',
                      }}
                    >
                      {String(day.d)}
                    </button>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </Dialog>
  );
}
