// The Settings page (SET-1 to SET-19, UI-26, UI-27, ABOUT-2, DEBUG-1, WEB-3): on the website it
// starts with `Display` and has no `Offline maps` entry and no browsed-tile entries.

import type { App } from '../../app/app';
import {
  COORDINATE_OPTIONS,
  OPACITY_VALUES,
  REUSE_OPTIONS,
  SHADE_OPTIONS,
  START_OPTIONS,
  type Settings,
} from '../../app/settings';
import { choiceDialog } from '../dialogs';
import { choiceEntry, el, heading, linkEntry, note, pageFrame, setSwitch, sliderEntry, switchEntry } from './common';

export const START_NOTE = 'Location access is off: the map opens at the last view.';
export const REUSE_NOTE = 'A search repeated within this time is answered without a request.';
export const CLEARED = 'Saved places cleared';
export const CLEAR_FAILED = 'Saved places could not be cleared. Try again.';

export interface SettingsDeps {
  app: App;
  root: HTMLElement;
  versionName: string;
  wakeLockAvailable: boolean;
  onBack(): void;
  openCustom(): void;
  /** Asks for location access when `My location` is selected (LOC-6); resolves to the access after. */
  askLocation(): Promise<void>;
  /** Whether location access is allowed now (LOC-7). */
  locationAllowed(): Promise<boolean>;
  /** Removes every saved place and answer (SRCH-29); false when the removal failed. */
  clearSavedPlaces(): boolean;
}

export class SettingsPage {
  readonly el: HTMLDivElement;
  private readonly content: HTMLDivElement;
  private readonly coordinates;
  private readonly startAt;
  private readonly startNote: HTMLParagraphElement;
  private readonly shade;
  private readonly custom: HTMLButtonElement;
  private readonly reuse;
  private readonly keepOn: HTMLButtonElement | null;
  private readonly opacity;
  private readonly clearMessage: HTMLParagraphElement;
  private readonly debug: [HTMLButtonElement, keyof Settings][] = [];
  private accessAllowed = true;

  constructor(private readonly d: SettingsDeps) {
    const f = pageFrame('settings-page', 'settings-back', 'settings-title', 'Settings', () => d.onBack());
    this.el = f.root;
    this.content = f.content;
    const app = d.app;
    const inner = f.inner;

    // Display.
    inner.append(heading('Display', 'settings-section-display'));
    this.coordinates = choiceEntry('Coordinates', 'setting-coordinates', () =>
      choiceDialog(d.root, 'Coordinates', COORDINATE_OPTIONS, app.s.coordinates, (o) => app.settings.update({ coordinates: o as Settings['coordinates'] })),
    );
    inner.append(this.coordinates.root);
    this.keepOn = null;
    if (d.wakeLockAvailable) {
      this.keepOn = switchEntry('Keep screen on', 'setting-keep-screen-on', () => app.settings.update({ keepScreenOn: !app.s.keepScreenOn }));
      inner.append(this.keepOn);
    }

    // Map.
    inner.append(heading('Map', 'settings-section-map'));
    this.startAt = choiceEntry('Start at', 'setting-start-at', () =>
      choiceDialog(d.root, 'Start at', START_OPTIONS, app.s.startAt, (o) => {
        app.settings.update({ startAt: o as Settings['startAt'] });
        if (o === 'My location') void this.askForLocation();
      }),
    );
    this.startNote = note(START_NOTE, 'setting-start-at-note');
    this.startNote.setAttribute('role', 'status');
    this.startNote.setAttribute('aria-live', 'polite');
    inner.append(this.startAt.root, this.startNote);
    this.opacity = sliderEntry(
      'Overlay opacity',
      'setting-overlay-opacity',
      'setting-overlay-opacity-value',
      OPACITY_VALUES.map((v) => `${v} %`),
      () => {},
      (i) => app.settings.update({ overlayOpacity: OPACITY_VALUES[i] }),
      false,
    );
    inner.append(this.opacity.root);

    // Calculation.
    inner.append(heading('Calculation', 'settings-section-calculation'));
    this.shade = choiceEntry('Shade resolution', 'setting-shade-resolution', () =>
      choiceDialog(d.root, 'Shade resolution', SHADE_OPTIONS, app.s.shadeResolution, (o) =>
        app.settings.update({ shadeResolution: o as Settings['shadeResolution'] }),
      ),
    );
    this.custom = linkEntry('Custom resolution', 'setting-custom-resolution', () => d.openCustom());
    inner.append(this.shade.root, this.custom);

    // Storage.
    inner.append(heading('Storage', 'settings-section-storage'));
    this.reuse = choiceEntry('Reuse searches for', 'setting-reuse-searches', () =>
      choiceDialog(d.root, 'Reuse searches for', REUSE_OPTIONS, app.s.reuseSearches, (o) =>
        app.settings.update({ reuseSearches: o as Settings['reuseSearches'] }),
      ),
    );
    inner.append(this.reuse.root, note(REUSE_NOTE, 'setting-reuse-searches-note'));
    const clear = el('button', 'outlined-button t-label pressable', 'clear-saved-button');
    clear.textContent = 'Clear saved places';
    this.clearMessage = note('', 'clear-saved-message');
    this.clearMessage.setAttribute('role', 'status');
    this.clearMessage.setAttribute('aria-live', 'polite');
    this.clearMessage.style.display = 'none';
    clear.addEventListener('click', () => {
      const ok = d.clearSavedPlaces();
      this.clearMessage.textContent = ok ? CLEARED : CLEAR_FAILED;
      this.clearMessage.style.display = '';
    });
    const clearRow = el('div');
    clearRow.append(clear);
    inner.append(clearRow, this.clearMessage);

    // Debug.
    inner.append(heading('Debug', 'settings-section-debug'));
    for (const [label, id, key] of [
      ['Timings', 'debug-switch-timings', 'debugTimings'],
      ['Tiles', 'debug-switch-tiles', 'debugTiles'],
      ['Day state', 'debug-switch-day-state', 'debugDayState'],
      ['Agreement check', 'debug-switch-agreement', 'debugAgreement'],
    ] as const) {
      const sw = switchEntry(label, id, () => app.settings.update({ [key]: !app.s[key] } as Partial<Settings>));
      this.debug.push([sw, key]);
      inner.append(sw);
    }

    // About (ABOUT-2).
    inner.append(heading('About', 'settings-section-about'));
    const line = (text: string, testid: string, href: string | null) => {
      const e = href ? el('a', 'about-line t-body', testid) : el('div', 'about-line t-body', testid);
      e.textContent = text;
      if (href && e instanceof HTMLAnchorElement) {
        e.href = href;
        e.target = '_blank';
        e.rel = 'noopener';
      }
      inner.append(e);
    };
    line(`Sunshine ${d.versionName}`, 'about-version', null);
    line('Licence: Apache-2.0', 'about-licence', 'https://www.apache.org/licenses/LICENSE-2.0');
    line(
      'Map data: © OpenStreetMap contributors, SRTM | Map style: © OpenTopoMap (CC-BY-SA)',
      'about-map-attribution',
      'https://www.openstreetmap.org/copyright',
    );
    line('Elevation: © Mapterhorn and its sources', 'about-elevation-attribution', 'https://mapterhorn.com/attribution/');
    line('Search: Photon by komoot, © OpenStreetMap contributors', 'about-search-attribution', 'https://photon.komoot.io/');
    line('Icons: Material Symbols (Apache License 2.0)', 'about-icons', null);
    line('Font: Atkinson Hyperlegible Next and Mono (SIL Open Font License 1.1)', 'about-font', null);

    app.onChange(() => this.render());
    this.render();
  }

  private async askForLocation(): Promise<void> {
    await this.d.askLocation();
    await this.checkAccess();
  }

  /** Reads the location access again (SET-8, LOC-7). */
  async checkAccess(): Promise<void> {
    this.accessAllowed = await this.d.locationAllowed();
    this.render();
  }

  /** The page is shown: the status line of `Clear saved places` is gone (SET-16). */
  shown(fresh: boolean): void {
    if (fresh) {
      this.clearMessage.style.display = 'none';
      this.clearMessage.textContent = '';
      this.content.scrollTop = 0;
    }
    void this.checkAccess();
  }

  render(): void {
    const s = this.d.app.s;
    this.coordinates.value.textContent = s.coordinates;
    this.startAt.value.textContent = s.startAt;
    this.shade.value.textContent = s.shadeResolution;
    this.reuse.value.textContent = s.reuseSearches;
    if (this.keepOn) setSwitch(this.keepOn, s.keepScreenOn);
    this.startNote.style.display = s.startAt === 'My location' && !this.accessAllowed ? '' : 'none';
    this.custom.style.display = s.shadeResolution === 'Custom' ? '' : 'none';
    this.opacity.set(OPACITY_VALUES.indexOf(s.overlayOpacity));
    for (const [sw, key] of this.debug) setSwitch(sw, !!s[key]);
  }
}
