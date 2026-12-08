// The place search service (SRCH-5 to SRCH-21, SRCH-29, NET-5, NET-6, NET-8, NET-10, NET-11, WEB-10,
// WEB-22): handles the search text, keeps the saved places and saved answers in the browser's
// storage, and sends requests to Photon through its own limiter (1 in progress, 1 per s, 10 per
// 10 s, 120 per hour).
//
// Stored form (localStorage):
//   sunshine.places   { "<key>": { "feature": <Photon GeoJSON feature>, "received": <epoch ms> }, … }
//   sunshine.answers  [ { "text": <normalized text>, "lat": <rounded>, "lon": <rounded>,
//                         "received": <epoch ms>, "keys": ["N31664302", …] }, … ]

import { parseCoordinates } from '../core/coords';
import { distance } from '../core/geo';
import { distanceText } from '../core/format';
import { HttpError, retryAfterMs } from '../platform/http';
import { RequestLimiter } from '../platform/limiter';
import {
  answerEntries,
  normalize,
  placeOf,
  requestUrl,
  rounded,
  savedMatches,
  type Entry,
  type PhotonFeature,
  type Place,
} from './places';
import { REUSE_MS, safeLocalStorage, type ReuseSearches } from './settings';

export const PLACES_KEY = 'sunshine.places';
export const ANSWERS_KEY = 'sunshine.answers';

export const NOTICE_OFFLINE = 'Offline · showing saved places';
export const NOTICE_SEARCHING = 'Searching…';
export const NOTICE_FAILED = 'Search unavailable · showing saved places';

const PHOTON_TIMEOUT_MS = 10_000;
const DEBOUNCE_MS = 300;

interface StoredPlace {
  feature: PhotonFeature;
  received: number;
}
interface StoredAnswer {
  text: string;
  lat: number;
  lon: number;
  received: number;
  keys: string[];
}

export interface SearchView {
  entries: Entry[];
  notice: string | null;
  noneFound: boolean;
  /** Whether the entries are coordinates (SRCH-25). */
  coordinates: boolean;
}

/** The limiter of photon.komoot.io (NET-5, WEB-22). */
export const photonLimiter = new RequestLimiter({
  maxInFlight: 1,
  windows: [
    { ms: 1000, max: 1 },
    { ms: 10_000, max: 10 },
    { ms: 3_600_000, max: 120 },
  ],
});

export class SearchService {
  private places = new Map<string, { place: Place; stored: StoredPlace }>();
  private answers: StoredAnswer[] = [];
  private readonly storage = safeLocalStorage();
  view: SearchView = { entries: [], notice: null, noneFound: false, coordinates: false };
  private text = '';
  private centre = { lat: 0, lon: 0 };
  private timer: ReturnType<typeof setTimeout> | null = null;
  private ctrl: AbortController | null = null;
  /** A request waits or runs (for the activity of the tests). */
  busy = false;

  constructor(
    private readonly reuse: () => ReuseSearches,
    private readonly online: () => boolean,
    private readonly changed: () => void,
  ) {
    this.load();
  }

  private load(): void {
    try {
      const raw = this.storage?.getItem(PLACES_KEY);
      const obj = raw ? JSON.parse(raw) : {};
      if (obj && typeof obj === 'object' && !Array.isArray(obj)) {
        for (const [k, v] of Object.entries(obj as Record<string, StoredPlace>)) {
          if (!v || typeof v !== 'object' || !v.feature) continue;
          const place = placeOf(v.feature);
          if (place) this.places.set(k, { place: { ...place, key: k }, stored: v });
        }
      }
    } catch {
      // Unreadable saved places: none.
    }
    try {
      const raw = this.storage?.getItem(ANSWERS_KEY);
      const arr = raw ? JSON.parse(raw) : [];
      if (Array.isArray(arr)) {
        this.answers = arr.filter(
          (a) => a && typeof a.text === 'string' && typeof a.lat === 'number' && typeof a.lon === 'number' && Array.isArray(a.keys),
        );
      }
    } catch {
      this.answers = [];
    }
  }

  /** The browser refused to store: no saved answer is reused (WEB-10). */
  private refused = false;

  private save(): void {
    try {
      const obj: Record<string, StoredPlace> = {};
      for (const [k, v] of this.places) obj[k] = v.stored;
      this.storage?.setItem(PLACES_KEY, JSON.stringify(obj));
      this.storage?.setItem(ANSWERS_KEY, JSON.stringify(this.answers));
    } catch (e) {
      // The browser refuses storage: the search works without saved places and answers (WEB-10).
      if (e instanceof DOMException && e.name === 'QuotaExceededError') {
        this.refused = true;
        this.places.clear();
        this.answers = [];
      }
    }
  }

  /** Removes every saved place and saved answer (SRCH-29); false when the removal failed. */
  clear(): boolean {
    try {
      this.storage?.removeItem(PLACES_KEY);
      this.storage?.removeItem(ANSWERS_KEY);
    } catch (e) {
      // Refused storage (private browsing, a full quota) holds nothing to clear (WEB-10).
      if (!(e instanceof DOMException && e.name === 'QuotaExceededError')) return false;
    }
    this.places.clear();
    this.answers = [];
    return true;
  }

  get savedPlaceCount(): number {
    return this.places.size;
  }

  /** Empties the text and cancels its handling (leaving the page, UI-2). */
  reset(): void {
    this.cancel();
    this.text = '';
    this.view = { entries: [], notice: null, noneFound: false, coordinates: false };
  }

  private cancel(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    this.ctrl?.abort();
    this.ctrl = null;
    this.busy = false;
  }

  /** Handles the current text (SRCH-5), around the page's crosshair (SRCH-4, UI-4). */
  handle(text: string, lat: number, lon: number): void {
    this.cancel();
    this.text = text;
    this.centre = { lat, lon };
    const online = this.online();
    const offlineNotice = online ? null : NOTICE_OFFLINE;
    if (!text.trim()) {
      this.set({ entries: [], notice: offlineNotice, noneFound: false, coordinates: false });
      return;
    }
    const c = parseCoordinates(text);
    if (c) {
      const m = distance(lat, lon, c.lat, c.lon);
      const entry: Entry = { key: null, title: c.title, line: 'coordinates', metres: m, distance: distanceText(m), lat: c.lat, lon: c.lon, extent: null };
      this.set({ entries: [entry], notice: offlineNotice, noneFound: false, coordinates: true });
      return;
    }
    const saved = this.saved(text, lat, lon);
    this.set({ entries: saved, notice: offlineNotice, noneFound: !online && saved.length === 0, coordinates: false });
    const norm = normalize(text);
    if (!online || norm.length < 3) return;
    this.timer = setTimeout(() => {
      this.timer = null;
      this.afterPause(norm, lat, lon, saved);
    }, DEBOUNCE_MS);
  }

  /** The page's text again after the device went online or offline (SRCH-5). */
  rehandle(): void {
    this.handle(this.text, this.centre.lat, this.centre.lon);
  }

  private saved(text: string, lat: number, lon: number): Entry[] {
    return savedMatches(
      Array.from(this.places.values(), (v) => v.place),
      text,
      lat,
      lon,
    );
  }

  private afterPause(norm: string, lat: number, lon: number, saved: Entry[]): void {
    const rl = rounded(lat);
    const ro = rounded(lon);
    const now = Date.now();
    const maxAge = REUSE_MS[this.reuse()];
    const a = this.answers.find((x) => x.text === norm && x.lat === rl && x.lon === ro);
    if (a && !this.refused && now - a.received < maxAge) {
      const places = a.keys.map((k) => this.places.get(k)?.place).filter((p): p is Place => !!p);
      const entries = answerEntries(places, lat, lon);
      this.set({ entries, notice: null, noneFound: entries.length === 0, coordinates: false });
      return;
    }
    this.request(norm, lat, lon, saved);
  }

  private request(norm: string, lat: number, lon: number, saved: Entry[]): void {
    const ctrl = new AbortController();
    this.ctrl = ctrl;
    this.busy = true;
    this.set({ entries: saved, notice: NOTICE_SEARCHING, noneFound: false, coordinates: false });
    const url = requestUrl(norm, lat, lon);
    photonLimiter
      .run(() => this.fetchAnswer(url, ctrl.signal), ctrl.signal)
      .then(
        (features) => {
          if (ctrl.signal.aborted) return;
          this.busy = false;
          this.ctrl = null;
          this.received(norm, lat, lon, features);
        },
        (e) => {
          if (ctrl.signal.aborted || (e instanceof HttpError && e.reason === 'aborted')) return;
          this.busy = false;
          this.ctrl = null;
          // A failed request is not retried (NET-10).
          this.set({ entries: saved, notice: NOTICE_FAILED, noneFound: saved.length === 0, coordinates: false });
        },
      );
  }

  /** GET of the answer with Photon's time limit (NET-6) and the answers of NET-9 and NET-11. */
  private async fetchAnswer(url: string, signal: AbortSignal): Promise<PhotonFeature[]> {
    const ctrl = new AbortController();
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      ctrl.abort();
    }, PHOTON_TIMEOUT_MS);
    const onAbort = () => ctrl.abort();
    signal.addEventListener('abort', onAbort, { once: true });
    try {
      let res: Response;
      try {
        res = await fetch(url, { mode: 'cors', signal: ctrl.signal });
      } catch {
        throw new HttpError(signal.aborted ? 'aborted' : timedOut ? 'timeout' : 'network');
      }
      const now = Date.now();
      if (res.status === 429) photonLimiter.pauseUntil(now + (retryAfterMs(res.headers, now) ?? 5000));
      if (res.status === 503) {
        const ms = retryAfterMs(res.headers, now);
        if (ms !== null) photonLimiter.pauseUntil(now + ms);
      }
      if (res.status !== 200) throw new HttpError('network');
      let body: unknown;
      try {
        body = await res.json();
      } catch {
        throw new HttpError(signal.aborted ? 'aborted' : timedOut ? 'timeout' : 'network');
      }
      const feats = (body as { features?: unknown })?.features;
      if (!Array.isArray(feats)) throw new HttpError('network');
      return feats as PhotonFeature[];
    } finally {
      clearTimeout(timer);
      signal.removeEventListener('abort', onAbort);
    }
  }

  private received(norm: string, lat: number, lon: number, features: PhotonFeature[]): void {
    const now = Date.now();
    const places: Place[] = [];
    for (const f of features) {
      const p = placeOf(f);
      if (!p) continue;
      places.push(p);
      this.places.set(p.key, { place: p, stored: { feature: f, received: now } });
    }
    const rl = rounded(lat);
    const ro = rounded(lon);
    this.answers = this.answers.filter((a) => !(a.text === norm && a.lat === rl && a.lon === ro));
    this.answers.push({ text: norm, lat: rl, lon: ro, received: now, keys: places.map((p) => p.key) });
    this.save();
    const entries = answerEntries(places, lat, lon);
    this.set({ entries, notice: null, noneFound: entries.length === 0, coordinates: false });
  }

  private set(v: SearchView): void {
    this.view = v;
    this.changed();
  }
}
