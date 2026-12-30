import { batch, computed, effect, type ReadonlySignal, signal, untracked } from '@preact/signals';
import { formatPosition } from '../core/coordinates';
import type { Extent } from '../core/map';
import { costOf, freeName, isWithin, LONGEST_NAME, seenExtent, sizeOf, tilesOf } from '../core/region';
import { OVERLAY_MIN_ZOOM } from '../core/overlay';
import type { KeptRegion, KeptTiles, Trail } from '../platform/port';
import { numbersIn, type Place, plain } from './places';
import { settings } from './settings';
import { recordIn } from './stored';
import { visibleArea } from './view';

export const isNameless = (typed: string) => plain(typed) === '';

/** What the phone keeps for the app with a region. Without a name of its own, it is called by the coordinates of its centre. */
interface Kept {
  readonly name: string | null;
  readonly area: Extent;
}

/** A region as the list shows it (REG-6). */
export interface Region extends Pick<KeptRegion, 'id' | 'state' | 'completedAt' | 'bytes'> {
  readonly name: string;
  readonly area: Extent;
  /** Rounded down, and 100 only when it is complete. */
  readonly percent: number;
}

/** What the visible area would cost as a region (REG-3). */
export interface Cost {
  readonly name: string;
  readonly widthKm: number;
  readonly heightKm: number;
  readonly bytes: number;
  readonly minutes: number;
}

/** What the page offers: the visible area, or why it can't be downloaded (REG-3). */
export type Offer = Cost | 'added' | 'too large' | 'across 180°';

/** Whether the visible area was added since the page was opened. */
export const isAdded = signal(false);

/** The page `Offline maps` (section 3.8 of the spec). */
export class Regions {
  /** The newest first. */
  readonly list: ReadonlySignal<readonly Region[]>;
  readonly offer: ReadonlySignal<Offer>;
  readonly isDownloading: ReadonlySignal<boolean>;

  private readonly tiles: Pick<KeptTiles, 'content' | 'addRegion' | 'changeRegion' | 'deleteRegion'>;
  /** The name that the visible area would get, or null where only the coordinates are left. */
  private readonly placeName: ReadonlySignal<string | null>;

  constructor(
    tiles: Pick<KeptTiles, 'content' | 'addRegion' | 'changeRegion' | 'deleteRegion'>,
    steps: Trail['steps'],
    recent: { readonly places: ReadonlySignal<readonly Place[]>; read(): void },
  ) {
    this.tiles = tiles;
    this.list = computed(() => named(tiles.content.value.regions).reverse());
    this.isDownloading = computed(() => tiles.content.value.regions.some(({ state }) => state === 'downloading'));
    const area = computed(() => visibleArea.value && seenExtent(visibleArea.value));
    this.placeName = computed(() => {
      const place = area.value && recent.places.value.find((one) => isWithin(area.value as Extent, one));
      return place ? freeName(place.title, this.names()) : null;
    });
    this.offer = computed(() => {
      if (isAdded.value) return 'added';
      if (!visibleArea.value || visibleArea.value.zoom < OVERLAY_MIN_ZOOM) return 'too large';
      if (!area.value) return 'across 180°';
      const name = this.placeName.value ?? freeName(centreOf(area.value), this.names());
      return { name, ...sizeOf(area.value), ...costOf(tilesOf(area.value)) };
    });

    const isOpen = computed(() => steps.value.includes('offlineMaps'));
    let wasOpen = isOpen.peek();
    effect(() => {
      if (isOpen.value && !wasOpen) isAdded.value = false;
      wasOpen = isOpen.value;
      if (isOpen.value) untracked(() => recent.read());
    });
  }

  /** Downloads the visible area (REG-3). */
  add(): void {
    if (typeof this.offer.peek() === 'string') return;
    const area = seenExtent(visibleArea.peek() as NonNullable<typeof visibleArea.value>) as Extent;
    const kept: Kept = { name: this.placeName.peek(), area };
    const last = Math.max(0, ...this.list.peek().map(({ id }) => id));
    batch(() => {
      isAdded.value = true;
      this.tiles.addRegion(Math.max(Date.now(), last + 1), JSON.stringify(kept), tilesOf(area));
    });
  }

  /** Gives a region the name that the user has typed (REG-6). */
  rename(id: number, typed: string): void {
    const region = this.list.peek().find((one) => one.id === id);
    const name = plain(typed);
    if (!region || !name || name === region.name) return;
    const kept: Kept = { name: freeName(plain(name.slice(0, LONGEST_NAME)), this.names(id)), area: region.area };
    this.tiles.changeRegion(id, JSON.stringify(kept));
  }

  delete(id: number): void {
    this.tiles.deleteRegion(id);
  }

  /** The names of the regions, or of all but one. */
  private names(except?: number): string[] {
    return this.list.value.filter(({ id }) => id !== except).map(({ name }) => name);
  }
}

/** What was kept with a region, or nothing when the text holds something else (STATE-4). */
function keptWith(text: string): Kept | null {
  const { name, area } = recordIn(text);
  const extent = numbersIn(area, 4) as Extent | undefined;
  return extent && (name === null || typeof name === 'string') ? { name, area: extent } : null;
}

/**
 * The regions with their names. Of those that are called by the same coordinates, the later ones get a number. One whose
 * text can't be read is left out: the list must not fail for it.
 */
function named(regions: readonly KeptRegion[]): Region[] {
  const all = regions.flatMap((region) => {
    const kept = keptWith(region.text);
    return kept ? { ...region, ...kept } : [];
  });
  const taken = all.flatMap(({ name }) => name ?? []);
  return all.map(({ id, state, completedAt, bytes, done, all: tiles, name: own, area }) => {
    const name = own ?? freeName(centreOf(area), taken);
    if (!own) taken.push(name);
    const percent = state === 'complete' ? 100 : Math.min(99, Math.floor((100 * done) / tiles));
    return { id, name, area, state, percent, completedAt, bytes };
  });
}

const centreOf = ([west, north, east, south]: Extent) =>
  formatPosition({ lat: (north + south) / 2, lon: (west + east) / 2 }, settings.coordinates.value);
