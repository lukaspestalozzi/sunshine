import { useComputed, useSignal } from '@preact/signals';
import { useLayoutEffect, useRef } from 'preact/hooks';
import type { Headline } from '../core/sunshine';
import {
  changesOffset,
  clockMinutes,
  dateText,
  type Day,
  dayAt,
  hoursOf,
  offsetIn,
  offsetText,
  stepCount,
  timeText,
} from '../core/time';
import type { Port } from '../platform/port';
import { stepMs } from '../state/resolution';
import { settings } from '../state/settings';
import type { Sun } from '../state/sun';
import {
  FIRST_DATE,
  LAST_DATE,
  lookAgain,
  lookedAt,
  selectClock,
  selectDate,
  selectedTime,
  selectNearest,
  selectNeighbour,
  selectNow,
} from '../state/time';
import { DateDialog } from './DateDialog';
import { Details } from './Details';
import { Disc } from './Disc';
import { ground, panelSize, safeWidth } from './ground';
import { Icon } from './Icon';
import { isOfBrowser } from './keys';
import type { Picture } from './picture';
import { TimeDialog } from './TimeDialog';
import { texts } from './texts';

/** What a row of the details needs besides its text. */
const DETAIL_PT = 14;

interface PanelProps {
  readonly port: Port;
  readonly sun: Sun;
  readonly picture: Picture;
}

/** The information panel (INFO-3). Its upper edge is the ridge. */
export function Panel({ port: { trail, pickers }, sun, picture }: PanelProps) {
  const { day, headline, periods } = sun;
  const body = useRef<HTMLDivElement>(null);
  const answer = useRef<HTMLDivElement>(null);
  const when = useRef<HTMLDivElement>(null);
  /** While a new place is computed, the lines keep the height that they had, so that the ridge doesn't jump. */
  const kept = useSignal(0);
  /** Whether the row with the buttons stays while the rest scrolls (INFO-3), and whether it stands beside the lines. */
  const rowStays = useSignal(false);
  const rowIsBeside = useSignal(false);
  useLayoutEffect(() => {
    const [all, lines, row] = [body.current as HTMLElement, answer.current as HTMLElement, when.current as HTMLElement];
    const pt = (element: Element, name: 'fontSize' | 'lineHeight' | 'paddingBottom') =>
      Number.parseFloat(getComputedStyle(element)[name]);
    const measure = () => {
      const { width, height } = all.getBoundingClientRect();
      if (periods.peek().kind !== 'loading') kept.value = lines.getBoundingClientRect().height;
      const line = pt(lines.firstElementChild as Element, 'lineHeight');
      // In a wide or low window, the row stands beside the lines, unless large text needs the width.
      const isBelow = lines.offsetWidth + row.offsetWidth > all.clientWidth;
      const [rem, padding] = [pt(document.documentElement, 'fontSize'), pt(all, 'paddingBottom')];
      const least = isBelow ? line + row.offsetHeight : Math.max(line, row.offsetHeight);
      panelSize.value = {
        width,
        body: height,
        leastBody: least + padding,
        rem,
      };
      // A very low window, or very large text on a phone on its side, leaves no room for a line that scrolls.
      const stays = isBelow ? row.offsetHeight + line : Math.max(lines.offsetHeight, row.offsetHeight) + DETAIL_PT + 1.5 * rem;
      const hasRoom = height > stays + padding - 1;
      rowStays.value = hasRoom && all.scrollHeight > all.clientHeight;
      rowIsBeside.value = !isBelow;
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(all);
    // While the details open, the panel stands still at its limit, but what is in it grows on.
    for (const part of all.children) observer.observe(part);
    return () => observer.disconnect();
  }, []);

  const title = useComputed(() => headlineText(headline.value, day.value));
  const steps = trail.steps.value;
  const today = useComputed(() => dayAt(lookedAt.value, day.value.zone).date);
  const date = useComputed(() => dateText(day.value.date, today.value.year));
  const time = useComputed(() => {
    const text = timeText(day.value, selectedTime.value);
    return changesOffset(day.value) ? `${text} ${offsetText(offsetIn(day.value, selectedTime.value))}` : text;
  });
  const pickDate = async () => {
    lookAgain();
    if (!pickers) return trail.open('date');
    const picked = await pickers.date(day.peek().date, FIRST_DATE, LAST_DATE);
    if (picked) selectDate(day.peek(), picked);
  };
  const pickTime = async () => {
    if (!pickers) return trail.open('time');
    const picked = await pickers.time(clockMinutes(day.peek(), selectedTime.peek()));
    if (picked !== null) selectClock(day.peek(), picked);
  };
  return (
    <>
      <section class="panel" style={{ '--body-limit': `${ground.value.bodyLimit}px`, '--hours': `${ground.value.hoursHeight}px` }}>
        <Ridge sun={sun} picture={picture} />
        <SunHandle sun={sun} picture={picture} />
        <div class="body" ref={body} data-row-stays={rowStays} data-row-beside={rowIsBeside}>
          <div class="answer" ref={answer} style={{ minHeight: periods.value.kind === 'loading' ? `${kept.value}px` : undefined }}>
            <h2>{title}</h2>
            <Periods sun={sun} />
          </div>
          <button
            type="button"
            class="show-details"
            aria-label={texts.showDetails}
            aria-expanded={settings.detailsOpen}
            aria-controls="details"
            onClick={() => {
              settings.detailsOpen.value = !settings.detailsOpen.value;
            }}
          >
            <Icon name="chevron_right" />
          </button>
          <Details sun={sun} />
          <div class="when" ref={when}>
            <button type="button" data-opens="date" onClick={pickDate}>
              {date}
            </button>
            <button type="button" data-opens="time" onClick={pickTime}>
              {time}
            </button>
            <button type="button" class="now" onClick={selectNow}>
              {texts.now}
            </button>
          </div>
        </div>
        <News title={title.value} isSettled={headline.value.says !== 'loading' && periods.value.kind !== 'loading'} />
      </section>
      {steps.includes('date') && <DateDialog day={day.value} today={today.value} back={trail.back} />}
      {steps.includes('time') && <TimeDialog day={day.value} back={trail.back} />}
    </>
  );
}

function headlineText(headline: Headline, day: Day): string {
  const time = (instant: number) => timeText(day, instant, selectedTime.value);
  switch (headline.says) {
    case 'sun':
      return texts.inSunUntil(time(headline.until));
    case 'shade':
      return texts.inShadeUntil(time(headline.until));
    case 'shade until sunset':
      return texts.inShadeUntilSunset;
    case 'shade all day':
      return texts.inShadeAllDay;
    case 'night until':
      return texts.nightUntil(time(headline.until));
    case 'night':
      return texts.night;
    case 'unknown':
      return texts.sunTimesUnknown;
    case 'loading':
      return texts.sunLoading;
  }
}

/** The line with the day's sun periods (INFO-8). It breaks between two periods, not inside one. */
function Periods({ sun: { day, periods } }: { sun: Pick<Sun, 'day' | 'periods'> }) {
  const all = periods.value;
  if (all.kind === 'loading') return <p />;
  if (all.kind === 'unknown') return <p>{texts.heightsMissing}</p>;
  if (all.value.length === 0) return <p>{texts.noSun}</p>;
  const time = (instant: number) => timeText(day.value, instant, selectedTime.value);
  return (
    <p>
      {texts.sun}
      {all.value.map(({ start, end }, i) => (
        <>
          {' '}
          {/* In one piece, because VoiceOver stops at every piece of text. */}
          <span key={start}>{`${time(start)}–${time(end)}${i < all.value.length - 1 ? ',' : ''}`}</span>
        </>
      ))}
    </p>
  );
}

/** How long a new headline must stand before a screen reader hears it. */
const SETTLED_MS = 800;

/** Says a new headline to a screen reader, once and at rest (LOOK-5). */
function News({ title, isSettled }: { title: string; isSettled: boolean }) {
  const said = useSignal('');
  useLayoutEffect(() => {
    if (!isSettled) {
      // Nobody must find the answer of another place.
      said.value = '';
      return;
    }
    const timer = setTimeout(() => {
      said.value = title;
    }, SETTLED_MS);
    return () => clearTimeout(timer);
  }, [title, isSettled]);
  return (
    <p class="quiet" role="status">
      {said.value}
    </p>
  );
}

/** Hour labels closer than this don't fit, in rem. */
const HOUR_REM = 1.75;
/** And none stands closer than this to an edge. */
const HOUR_EDGE_REM = 1.25;

/** The ridge, the sun's path and the hours. A tap on them selects the time there (INFO-5). */
function Ridge({ sun: { day, isLoading }, picture }: { sun: Sun; picture: Picture }) {
  const { ridge, land, unknown, path, lit, span } = picture;
  const hours = useComputed(() => {
    const { start, end } = span.value;
    const all = hoursOf(day.value)
      .map(({ instant, hour }) => ({ hour, x: picture.xOf(instant), instant }))
      .filter(({ instant }) => instant >= start && instant <= end);
    const { rem } = panelSize.value;
    const { left, right } = safeWidth.value;
    const perHour = ((right - left) * 3_600_000) / (end - start);
    const every = [1, 2, 3, 4, 6, 12].find((count) => count * perHour >= HOUR_REM * rem) ?? 24;
    return all.filter(({ hour, x }) => hour % every === 0 && x >= left + HOUR_EDGE_REM * rem && x <= right - HOUR_EDGE_REM * rem);
  });
  const down = useRef<[number, number]>([0, 0]);
  return (
    <svg class="ridge" height={ground.value.hoursHeight} aria-hidden="true">
      <defs>
        {/* LOOK-3, DESIGN.md: stripes 2.5 pt wide, 8 pt apart. */}
        <pattern id="unknown" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width="8" height="8" class="fog" />
          <rect width="2.5" height="8" class="hatch" />
        </pattern>
      </defs>
      <path
        class="land"
        d={land}
        onPointerDown={({ clientX, clientY }) => {
          down.current = [clientX, clientY];
        }}
        onClick={({ clientX, clientY, currentTarget }) => {
          const [x, y] = down.current;
          if (Math.hypot(clientX - x, clientY - y) > TAP_PT) return;
          const left = currentTarget.ownerSVGElement?.getBoundingClientRect().left ?? 0;
          selectNearest(day.peek(), span.peek(), picture.instantAt(clientX - left));
        }}
      />
      <path class="unknown" d={unknown} />
      <path class="edge" data-faded={isLoading} d={ridge} />
      <path class="halo" d={path} />
      <path class="path" d={path} />
      {lit.value.map((d, i) => (
        <g key={i} class="lit">
          <path d={d} />
          <path d={d} />
        </g>
      ))}
      {hours.value.map(({ instant, hour, x }) => (
        <text key={instant} x={x} y={2 + panelSize.value.rem}>
          {hour}
        </text>
      ))}
    </svg>
  );
}

/** A finger that moves farther than this drags. */
const TAP_PT = 8;
/** The sun follows once the finger has moved this far. */
const GRAB_PT = 3;

/** The sun on its path with its time (INFO-5): to drag, and as `Time of day` for the keyboard and a screen reader. */
function SunHandle({ sun: { day, state }, picture }: { sun: Sun; picture: Picture }) {
  const place = picture.sun.value;
  const drag = useRef<{ id: number; from: number; offset: number; moves: boolean } | null>(null);
  const index = useComputed(() => Math.round((selectedTime.value - day.value.start) / stepMs.value));
  const time = useComputed(() => timeText(day.value, selectedTime.value));
  const step = (direction: 'earlier' | 'later') => selectNeighbour(day.peek(), direction);
  const follow = (event: PointerEvent) => {
    const now = drag.current;
    if (!now || event.pointerId !== now.id) return;
    if (!now.moves && Math.abs(event.clientX - now.from) < GRAB_PT) return;
    now.moves = true;
    selectNearest(day.peek(), picture.span.peek(), picture.instantAt(event.clientX - now.offset));
  };
  const letGo = (event: PointerEvent) => {
    if (event.pointerId === drag.current?.id) drag.current = null;
  };
  return (
    <>
      <div
        class="sun"
        onPointerDown={(event) => {
          // On a Mac, a click with Ctrl opens the browser's menu.
          if (event.button !== 0 || event.ctrlKey || drag.current) return;
          event.currentTarget.setPointerCapture(event.pointerId);
          drag.current = { id: event.pointerId, from: event.clientX, offset: event.clientX - place.x, moves: false };
        }}
        onPointerMove={follow}
        onPointerUp={letGo}
        onPointerCancel={letGo}
        onLostPointerCapture={letGo}
      >
        <span class="needle" style={{ translate: `${place.x}px ${place.y}px`, height: `${-place.y}px` }} />
        <span class="time" style={{ left: `${place.labelLeft}px`, top: `${place.labelTop}px` }} aria-hidden="true">
          {time}
        </span>
        <span class="grip" style={{ translate: `${place.x}px ${place.y}px` }}>
          <Disc radius={10} state={state} />
          <input
            type="range"
            aria-label={texts.timeOfDay}
            aria-valuetext={time}
            min={0}
            max={stepCount(day.value, stepMs.value) - 1}
            step={1}
            value={index}
            onKeyDown={(event) => {
              const direction = KEYS[event.key];
              if (!direction || isOfBrowser(event)) return;
              event.preventDefault();
              step(direction);
            }}
            // A screen reader moves the control by as much as it likes. Each time counts as one step.
            onInput={({ currentTarget }) => {
              const change = Number(currentTarget.value) - index.peek();
              if (change !== 0) step(change > 0 ? 'later' : 'earlier');
              currentTarget.value = String(index.peek());
            }}
          />
        </span>
      </div>
      <button type="button" class="quiet" onClick={() => step('earlier')}>
        {texts.earlier}
      </button>
      <button type="button" class="quiet" onClick={() => step('later')}>
        {texts.later}
      </button>
    </>
  );
}

const KEYS: Readonly<Record<string, 'earlier' | 'later'>> = {
  ArrowLeft: 'earlier',
  ArrowDown: 'earlier',
  ArrowRight: 'later',
  ArrowUp: 'later',
};
