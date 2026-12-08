// The app state kept while the page runs (UI-3, UI-6, DOM-30): the selected time, the overlay
// selection, the page shown, the attribution card, the online state, the settings, and the
// services every screen uses. Screens read it and call its methods; `changed()` tells the
// listeners, batched in a microtask so that a change shows without waiting for a timer.

import { dayContaining, roundToStep, type Day } from '../core/time';
import { deviceZone } from '../platform/zone';
import { DebugRecords } from './debug';
import { resolutionOf, SettingsStore, type Settings } from './settings';

export type Page = 'map' | 'settings' | 'custom-resolution' | 'search';
export type OverlayMode = 'off' | 'sun-shade';

/** How long the attribution card stays expanded (ABOUT-1). */
export const ATTRIBUTION_MS = 5000;

export interface Area {
  lat: number;
  lon: number;
  zoom: number;
  width: number;
  height: number;
}

export class App {
  readonly settings: SettingsStore;
  /** The device's time zone when the app started (DOM-15). */
  readonly zone: string;
  readonly debug = new DebugRecords();
  /** The selected instant (DOM-16), epoch ms. */
  selectedTime: number;
  overlay: OverlayMode = 'off';
  page: Page = 'map';
  /** The area a page works on (UI-4): the Search page's crosshair, zoom and map size. */
  pageArea: Area | null = null;
  /** The attribution card: expanded, and when it was (last) shown expanded (ABOUT-1, UI-50). */
  attributionExpanded = true;
  attributionShownAt: number;
  online: boolean;
  /** Whether a request limit has held a needed request back for more than 2 s (WEB-22). */
  slowed = false;
  /** A screen reader is on (the tests' configuration; browsers do not report screen readers). */
  screenReader = false;
  private listeners = new Set<() => void>();
  private scheduled = false;
  private attributionTimer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    this.settings = new SettingsStore();
    this.zone = deviceZone();
    this.selectedTime = Math.floor(Date.now() / 60_000) * 60_000;
    this.online = typeof navigator === 'undefined' ? true : navigator.onLine;
    this.attributionShownAt = Date.now();
    this.armAttribution();
    this.settings.onChange(() => this.changed());
  }

  get s(): Settings {
    return this.settings.get();
  }

  onChange(l: () => void): () => void {
    this.listeners.add(l);
    return () => this.listeners.delete(l);
  }

  /** Tells the listeners, once per microtask. */
  changed(): void {
    if (this.scheduled) return;
    this.scheduled = true;
    queueMicrotask(() => {
      this.scheduled = false;
      for (const l of this.listeners) l();
    });
  }

  /** The step of the time tape (TIME-8): the shade resolution's step under `Sun & shade`, else 5 min. */
  get tapeStep(): number {
    return this.overlay === 'sun-shade' ? resolutionOf(this.s).step : 5;
  }

  get selectedDay(): Day {
    return dayContaining(this.selectedTime, this.zone);
  }

  /** Sets the selected time; under `Sun & shade` it is rounded to a step (TIME-13). */
  setSelectedTime(t: number, round = this.overlay === 'sun-shade'): void {
    const v = round ? roundToStep(t, dayContaining(t, this.zone), this.tapeStep) : t;
    if (v === this.selectedTime) return;
    this.selectedTime = v;
    this.changed();
  }

  setOverlay(mode: OverlayMode): void {
    if (mode === this.overlay) return;
    this.overlay = mode;
    if (mode === 'sun-shade') {
      const t = roundToStep(this.selectedTime, this.selectedDay, this.tapeStep);
      this.selectedTime = t;
    }
    this.changed();
  }

  /** Whether the first-run hint is shown now (MAP-14): not dismissed, and `Off` selected. */
  get hintShown(): boolean {
    return !this.s.hintDismissed && this.overlay === 'off';
  }

  private armAttribution(): void {
    if (this.attributionTimer) clearTimeout(this.attributionTimer);
    this.attributionTimer = null;
    if (!this.attributionExpanded) return;
    const left = this.attributionShownAt + ATTRIBUTION_MS - Date.now();
    if (left <= 0) {
      this.attributionExpanded = false;
      this.changed();
      return;
    }
    this.attributionTimer = setTimeout(() => this.armAttribution(), left);
  }

  /** The first map gesture or tap collapses the attribution card (ABOUT-1). */
  collapseAttribution(): void {
    if (!this.attributionExpanded) return;
    this.attributionExpanded = false;
    if (this.attributionTimer) clearTimeout(this.attributionTimer);
    this.attributionTimer = null;
    this.changed();
  }

  /** The attribution button shows the card again, expanded, for 5 s (UI-50). */
  expandAttribution(): void {
    this.attributionExpanded = true;
    this.attributionShownAt = Date.now();
    this.armAttribution();
    this.changed();
  }

  dismissHint(): void {
    this.settings.update({ hintDismissed: true });
    // After `Got it` the attribution is collapsed (UI-50).
    this.collapseAttribution();
    this.changed();
  }
}
