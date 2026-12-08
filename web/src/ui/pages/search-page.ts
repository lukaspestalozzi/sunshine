// The Search page (SRCH-1 to SRCH-29, UI-31): the field with its clear button, the notice, `No places
// found`, the result list and the attribution line. It works on the area of the map when it was
// opened (UI-4).

import type { App } from '../../app/app';
import type { Entry } from '../../app/places';
import type { SearchService } from '../../app/search';
import { icon } from '../icons';
import { el } from './common';

export interface SearchDeps {
  app: App;
  service: SearchService;
  onBack(): void;
  choose(e: Entry): void;
}

export class SearchPage {
  readonly el = el('div', 'page', 'search-page');
  readonly field = el('input', 'search-field t-body', 'search-field');
  private readonly clear = el('button', 'back-button pressable', 'search-clear');
  private readonly notice = el('div', 'search-text t-secondary c-slate', 'search-notice');
  private readonly none = el('div', 'search-text t-secondary c-slate', 'search-none-found');
  private readonly list = el('div', '', 'search-results');
  private readonly content = el('div', 'page-content');
  private readonly inner = el('div');
  private readonly live = el('div', 'sr-only');
  private readonly attribution = el('div', 'search-text t-small c-slate', 'search-attribution');

  constructor(private readonly d: SearchDeps) {
    const bar = el('div', 'search-bar');
    bar.style.paddingLeft = 'calc(4px + env(safe-area-inset-left, 0px))';
    bar.style.paddingRight = 'calc(8px + env(safe-area-inset-right, 0px))';
    bar.style.paddingTop = 'env(safe-area-inset-top, 0px)';
    const back = el('button', 'back-button pressable', 'search-back');
    back.append(icon('arrow_back'));
    back.setAttribute('aria-label', 'Back');
    back.addEventListener('click', () => d.onBack());
    const box = el('div', 'search-field-box');
    this.field.type = 'search';
    this.field.placeholder = 'Search places or coordinates';
    this.field.setAttribute('aria-label', 'Search places or coordinates');
    this.field.autocomplete = 'off';
    this.field.spellcheck = false;
    this.field.setAttribute('enterkeyhint', 'search');
    this.field.addEventListener('input', () => this.changedText());
    this.field.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        // Escape closes the page (WEB-11), not only the field's own clearing.
        e.preventDefault();
      }
    });
    this.clear.append(icon('close'));
    this.clear.setAttribute('aria-label', 'Clear');
    this.clear.addEventListener('click', () => {
      this.field.value = '';
      this.changedText();
      this.field.focus();
    });
    box.append(this.field, this.clear);
    bar.append(back, box);
    this.notice.setAttribute('role', 'status');
    this.notice.setAttribute('aria-live', 'polite');
    this.none.textContent = 'No places found';
    this.none.setAttribute('role', 'status');
    this.none.setAttribute('aria-live', 'polite');
    this.live.setAttribute('aria-live', 'polite');
    this.live.dataset.testid = 'search-results-count';
    this.attribution.append(
      document.createTextNode('Search: '),
      link('Photon', 'https://photon.komoot.io/'),
      document.createTextNode(' by komoot, © '),
      link('OpenStreetMap', 'https://www.openstreetmap.org/copyright'),
      document.createTextNode(' contributors'),
    );
    this.list.setAttribute('role', 'list');
    this.list.setAttribute('aria-live', 'polite');
    this.inner.className = 'search-inner';
    this.inner.style.maxWidth = '600px';
    this.inner.style.margin = '0 auto';
    this.inner.append(this.notice, this.none, this.list, this.attribution);
    this.content.append(this.inner);
    this.el.append(bar, this.content, this.live);
    this.render();
  }

  private changedText(): void {
    const a = this.d.app.pageArea;
    if (!a) return;
    this.d.service.handle(this.field.value, a.lat, a.lon);
    this.render();
  }

  /** The page opens with an empty, focused field (SRCH-4). */
  opened(): void {
    this.field.value = '';
    this.d.service.reset();
    this.changedText();
    this.field.focus({ preventScroll: true });
    this.content.scrollTop = 0;
  }

  /** The device went online or offline while the page is shown (SRCH-5). */
  networkChanged(): void {
    this.d.service.rehandle();
  }

  render(): void {
    const v = this.d.service.view;
    this.clear.style.display = this.field.value ? '' : 'none';
    this.notice.textContent = v.notice ?? '';
    this.notice.style.display = v.notice ? '' : 'none';
    this.none.style.display = v.noneFound ? '' : 'none';
    const rows = v.entries.map((e, i) => {
      const n = i + 1;
      const row = el('button', 'search-row pressable', `search-result-${n}`);
      row.setAttribute('role', 'listitem');
      const texts = el('div');
      texts.style.minWidth = '0';
      const title = el('div', 't-body', `search-result-${n}-title`);
      title.style.fontWeight = '600';
      title.textContent = e.title;
      const line = el('div', 't-secondary c-slate', `search-result-${n}-line`);
      line.textContent = e.line;
      texts.append(title, line);
      const dist = el('div', 't-value c-slate', `search-result-${n}-distance`);
      dist.style.flex = 'none';
      dist.textContent = e.distance;
      row.append(texts, dist);
      row.addEventListener('click', () => this.d.choose(e));
      return row;
    });
    const key = JSON.stringify(v.entries.map((e) => [e.title, e.line, e.distance]));
    if (this.list.dataset.key !== key) {
      this.list.dataset.key = key;
      this.list.replaceChildren(...rows);
      this.live.textContent = v.entries.length ? `${v.entries.length} results` : '';
    }
    this.list.style.display = v.entries.length ? '' : 'none';
    this.attribution.style.display = v.entries.length ? '' : 'none';
  }
}

function link(text: string, href: string): HTMLAnchorElement {
  const a = document.createElement('a');
  a.textContent = text;
  a.href = href;
  a.target = '_blank';
  a.rel = 'noopener';
  return a;
}
