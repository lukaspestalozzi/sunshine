// The information panel (SUN-6 to SUN-8, PSUN-9, PSUN-11, TIME-2, TIME-3, TIME-17, UI-18, UI-51):
// the pinned date/time row, the state badge and the headline, the time tape, the footer row and
// the details. The map screen places the panel; this module lays out its content at an inner width.

import { icon, setIcon } from './icons';
import { baselineOffset, fontOf, measure } from './text';
import type { TimeTape } from './tape';

export type BadgeState = 'sun' | 'shade' | 'night' | 'unknown' | 'not computed';

export interface DetailTexts {
  altitude: string;
  dayLength: string;
  azimuth: string;
  elevation: string;
  sunrise: string;
  sunset: string;
  civilDawn: string;
  civilDusk: string;
  wholeDay: string | null;
  zone: string;
}

export interface PanelModel {
  date: string;
  time: string;
  badge: BadgeState;
  /** The headline's parts after `Sunshine`: each period (`10:09–14:51`) or one word (`all day`, …). */
  headline: string[];
  headlineIsPeriods: boolean;
  progress: string;
  expanded: boolean;
  details: DetailTexts;
}

const BADGE_TEXT: Record<BadgeState, string> = {
  sun: 'Sun',
  shade: 'Shade',
  night: 'Night',
  unknown: 'Unknown',
  'not computed': '…',
};
const BADGE_CLASS: Record<BadgeState, string> = {
  sun: 'sun',
  shade: 'shade',
  night: 'night',
  unknown: 'unknown',
  'not computed': 'computing',
};

const CELLS: [keyof DetailTexts, string, string][] = [
  ['altitude', 'Altitude', 'details-altitude'],
  ['dayLength', 'Day length', 'details-day-length'],
  ['azimuth', 'Azimuth', 'details-azimuth'],
  ['elevation', 'Elevation', 'details-elevation'],
  ['sunrise', 'Sunrise', 'details-sunrise'],
  ['sunset', 'Sunset', 'details-sunset'],
  ['civilDawn', 'Civil dawn', 'details-civil-dawn'],
  ['civilDusk', 'Civil dusk', 'details-civil-dusk'],
];

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', testid = ''): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (testid) e.dataset.testid = testid;
  return e;
}

export interface PanelActions {
  date(): void;
  time(): void;
  now(): void;
  toggleDetails(): void;
}

export class InfoPanel {
  readonly el = el('div', 'floating panel', 'sun-panel');
  private readonly pinned = el('div', 'pinned');
  private readonly row = el('div', 'dt-row');
  private readonly scroller = el('div', 'scroller');
  readonly dateChip = el('button', 'chip pressable touch48', 'date-button');
  readonly timeChip = el('button', 'chip pressable touch48', 'selected-time');
  readonly nowButton = el('button', 'chip now pressable touch48', 'now-button');
  private readonly dateText = el('span', 't-label');
  private readonly timeText = el('span', 't-label');
  private readonly stateRow = el('div', 'state-row');
  private readonly badge = el('div', 'badge t-badge', 'sun-state');
  private readonly headline = el('div', 'headline t-headline', 'sunshine-headline');
  private readonly footer = el('div', 'footer');
  readonly detailsToggle = el('button', 'details-toggle t-label pressable', 'details-toggle');
  private readonly toggleIcon = icon('expand_more');
  private readonly progress = el('div', 't-value c-slate', 'tape-progress');
  private readonly details = el('div', 'details', 'details');
  private readonly grid = el('div', 'grid');
  private readonly values = new Map<string, HTMLElement>();
  private readonly wholeDay = el('div', 'span t-value', 'details-whole-day');
  private readonly zoneCell = el('div', 'cell span', 'details-time-zone');
  private readonly zoneValue = el('div', 't-value');
  private model: PanelModel | null = null;
  private headlineLines: string[] = [];
  /** Heights of the last layout. */
  pinnedHeight = 60;
  naturalHeight = 220;

  constructor(
    private readonly tape: TimeTape,
    actions: PanelActions,
  ) {
    this.el.setAttribute('role', 'region');
    this.el.setAttribute('aria-label', 'Sun');
    this.dateChip.append(this.dateText);
    this.timeChip.append(this.timeText);
    const nowText = el('span', 't-label');
    nowText.textContent = 'Now';
    this.nowButton.append(nowText);
    this.dateChip.addEventListener('click', () => actions.date());
    this.timeChip.addEventListener('click', () => actions.time());
    this.nowButton.addEventListener('click', () => actions.now());
    for (const b of [this.dateChip, this.timeChip, this.nowButton]) b.append(touchExtension());
    this.row.append(this.dateChip, this.timeChip, this.nowButton);
    this.pinned.append(this.row);

    this.stateRow.append(this.badge, this.headline);
    this.headline.setAttribute('role', 'heading');
    this.headline.setAttribute('aria-level', '2');

    const label = el('span');
    label.textContent = 'Details';
    this.detailsToggle.append(label, this.toggleIcon);
    this.detailsToggle.setAttribute('aria-expanded', 'false');
    this.detailsToggle.setAttribute('aria-label', 'Show details');
    this.detailsToggle.addEventListener('click', () => actions.toggleDetails());
    this.footer.append(this.detailsToggle, this.progress);

    for (const [key, text, id] of CELLS) {
      const cell = el('div', 'cell', id);
      cell.setAttribute('role', 'group');
      const l = el('div', 't-secondary c-slate');
      l.textContent = text;
      const v = el('div', 't-value');
      cell.append(l, v);
      this.values.set(key, v);
      this.grid.append(cell);
    }
    this.zoneCell.setAttribute('role', 'group');
    const zl = el('div', 't-secondary c-slate');
    zl.textContent = 'Time zone';
    this.zoneCell.append(zl, this.zoneValue);
    this.details.append(this.grid, this.wholeDay, this.zoneCell);

    this.scroller.append(this.stateRow, tape.el, this.footer, this.details);
    this.el.append(this.pinned, this.scroller);
    this.scroller.addEventListener('scroll', () => this.updateRule());
  }

  update(m: PanelModel): void {
    this.model = m;
    this.dateText.textContent = m.date;
    this.timeText.textContent = m.time;
    this.badge.textContent = BADGE_TEXT[m.badge];
    this.badge.className = `badge t-badge ${BADGE_CLASS[m.badge]}`;
    this.badge.dataset.state = m.badge;
    this.progress.textContent = m.progress;
    setIcon(this.toggleIcon, m.expanded ? 'expand_less' : 'expand_more');
    this.detailsToggle.setAttribute('aria-expanded', String(m.expanded));
    this.detailsToggle.setAttribute('aria-label', m.expanded ? 'Hide details' : 'Show details');
    this.details.style.display = m.expanded ? '' : 'none';
    const d = m.details;
    for (const [key, label] of CELLS) {
      const v = this.values.get(key)!;
      v.textContent = d[key] as string;
      v.parentElement!.setAttribute('aria-label', `${label} ${d[key]}`);
    }
    this.zoneCell.setAttribute('aria-label', `Time zone ${d.zone}`);
    this.wholeDay.textContent = d.wholeDay ?? '';
    this.wholeDay.style.display = d.wholeDay ? '' : 'none';
    this.zoneValue.textContent = d.zone;
  }

  /** Lays out the content at an inner width; returns the panel's natural height (without padding). */
  layout(inner: number): number {
    const m = this.model;
    if (!m) return 0;
    const lf = fontOf('label');
    const lineH = Math.max(48, lf.lineHeight + 8 + 20);
    const chipH = Math.max(40, lf.lineHeight + 20);
    const dw = measure(m.date, 'label') + 24;
    const tw = measure(m.time, 'label') + 24;
    const nw = measure('Now', 'label') + 24;
    let lines = 1;
    let tx = dw + 8;
    let ty = 0;
    let ny = 0;
    if (dw + 8 + tw + 8 + nw > inner) {
      lines = 2;
      ny = lineH;
      if (dw + 8 + tw > inner) {
        tx = 0;
        ty = lineH;
      }
    }
    const place = (b: HTMLElement, x: number, y: number, w: number) => {
      b.style.left = `${x}px`;
      b.style.top = `${y + (lineH - chipH) / 2}px`;
      b.style.width = `${w}px`;
      b.style.height = `${chipH}px`;
    };
    place(this.dateChip, 0, 0, dw);
    place(this.timeChip, tx, ty, tw);
    place(this.nowButton, inner - nw, ny, nw);
    this.row.style.height = `${lines * lineH}px`;
    this.pinnedHeight = lines * lineH;

    // Badge and headline (UI-18, UI-51).
    const bw = measure('Unknown', 'badge') + 20;
    const bf = fontOf('badge');
    const bh = Math.max(28, bf.lineHeight + 10);
    this.badge.style.width = `${bw}px`;
    this.badge.style.height = `${bh}px`;
    this.badge.style.borderRadius = `${bh / 2}px`;
    const hx = bw + 10;
    const hw = inner - hx;
    this.headline.style.left = `${hx}px`;
    this.headline.style.width = `${hw}px`;
    const lines2 = this.headlineLayout(m, hw);
    const hf = fontOf('headline');
    const badgeBase = (bh - bf.lineHeight) / 2 + baselineOffset('badge');
    const headTop = badgeBase - baselineOffset('headline');
    this.headline.style.top = `${headTop}px`;
    const n = lines2;
    const stateH = Math.max(bh, hf.lineHeight * n);
    this.stateRow.style.height = `${stateH}px`;

    // Tape (UI-19): 40 pt plus the line height of Small.
    const tapeH = 40 + fontOf('small').lineHeight;
    this.tape.el.style.height = `${tapeH}px`;
    this.tape.setSize(inner, tapeH);

    // Footer.
    const footerH = Math.max(48, fontOf('label').lineHeight + 8);
    this.footer.style.height = `${footerH}px`;

    let h = this.pinnedHeight + 8 + stateH + 12 + tapeH + footerH;
    if (m.expanded) {
      const col = (inner - 12) / 2;
      this.grid.style.gridTemplateColumns = `${col}px ${col}px`;
      h += 8 + this.details.scrollHeight;
    }
    this.naturalHeight = h;
    return h;
  }

  /** Breaks the headline as UI-18 says; returns its number of lines. */
  private headlineLayout(m: PanelModel, width: number): number {
    const tokens = m.headline.map((p, i) => (m.headlineIsPeriods && i < m.headline.length - 1 ? `${p},` : p));
    const lines: string[] = [];
    let cur = 'Sunshine';
    for (const t of tokens) {
      const cand = `${cur} ${t}`;
      if (measure(cand, 'headline') <= width + 0.01) cur = cand;
      else {
        lines.push(cur);
        cur = t;
      }
    }
    lines.push(cur);
    const key = lines.join('\n') + `@${Math.round(width)}`;
    if (key !== this.headlineLines.join('\n') + `@${Math.round(width)}` || this.headline.childElementCount !== lines.length) {
      this.headline.replaceChildren(
        ...lines.map((l) => {
          const s = el('span', 'hl-line');
          s.textContent = l;
          if (measure(l, 'headline') > width + 0.01) s.classList.add('wrap');
          return s;
        }),
      );
      this.headlineLines = lines;
    }
    // A line wider than the width wraps inside its own block.
    let n = 0;
    const lh = fontOf('headline').lineHeight;
    for (const child of Array.from(this.headline.children) as HTMLElement[]) {
      n += child.classList.contains('wrap') ? Math.max(1, Math.round(child.offsetHeight / lh)) : 1;
    }
    return n;
  }

  /** Sets the panel's height (null: natural) and its paddings. */
  place(padTop: number, padBottom: number, padLeft: number, padRight: number, contentHeight: number, natural: number): void {
    this.el.style.padding = `${padTop}px ${padRight}px ${padBottom}px ${padLeft}px`;
    const scrollH = Math.max(0, contentHeight - this.pinnedHeight);
    this.scroller.style.height = `${scrollH}px`;
    this.scroller.style.overflowY = contentHeight < natural - 0.5 ? 'auto' : 'hidden';
    this.updateRule();
  }

  private updateRule(): void {
    this.pinned.classList.toggle('ruled', this.scroller.scrollTop > 0);
  }

  get scrollElement(): HTMLElement {
    return this.scroller;
  }
}

/** A real child that extends a 40 pt control to a 48 pt touch box (UI-45, SEAMS.md). */
export function touchExtension(): HTMLSpanElement {
  const t = document.createElement('span');
  t.className = 'touch-ext';
  t.setAttribute('aria-hidden', 'true');
  return t;
}
