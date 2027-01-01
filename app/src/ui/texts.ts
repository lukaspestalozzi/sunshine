import type { RegionState } from '../platform/port';
import type { ImageSource } from '../state/maps';
import type { Cost, Region } from '../state/regions';
import type { Result } from '../state/result';

/** A part of a line that links to an address. */
export interface LinkText {
  readonly text: string;
  readonly to: string;
}

/** A line of text with links. The parts in a list of their own stay on one line, as a bracket and what it holds. */
export type LineText = readonly (string | LinkText | readonly (string | LinkText)[])[];

const halfUp = (value: number) => Math.floor(value + 0.5);
const mebibytes = (value: number) => `${Math.round(value)} MiB`;

/** Whom the line of sources names for each. */
const OWNERS: Readonly<Record<ImageSource, readonly string[]>> = {
  winter: ['swisstopo'],
  openTopoMap: ['OpenStreetMap', 'OpenTopoMap'],
  routes: ['swisstopo', 'SAC'],
};

/** Every text of the app, in the words of the spec and the design. */
export const texts = {
  map: 'Map',
  /** The line of sources (VIEW-13). */
  attribution: (sources: readonly ImageSource[]) =>
    `© ${[...new Set([...sources.flatMap((source) => OWNERS[source]), 'Mapterhorn'])].join(', ')}`,
  mapInformation: 'Map information',
  sunAndShade: 'Sun and shade',
  myLocation: 'My location',
  mapLayers: 'Map layers',
  noWinterMap: 'No Swiss winter map here',
  skiRoutes: 'Ski routes',
  noRouteData: 'No ski route data here',
  routesUnavailable: 'Ski routes unavailable',
  routesLoading: 'Loading ski routes …',
  locationStates: { idle: 'Position not known', waiting: 'Waiting for the position', ready: 'Position known' },
  locationNotices: {
    'access is off': 'Location access is off for Sunshine.',
    'switched off': 'Location is switched off.',
    approximate: 'Approximate location only. Allow precise location for your exact position.',
    'no position': 'Your browser gives no position right now.',
  },
  startWithoutAccess: 'Location access is off: the map opens at the last view.',
  computing: 'Computing sun and shade …',
  zoomInToSee: 'Zoom in to see sun and shade',
  shade: 'Shade',
  unknownShade: 'Unknown',
  zoomIn: 'Zoom in',
  zoomOut: 'Zoom out',
  altitude: 'Altitude',
  slope: 'Slope',
  sunOnSlope: 'Sun on slope',
  degrees: (degrees: number) => `${Math.round(degrees)}°`,
  none: 'none',
  metres: (metres: number) => `${Math.round(metres)} m`,
  loading: '…',
  unknown: 'unknown',
  inSunUntil: (time: string) => `In the sun until ${time}`,
  inShadeUntil: (time: string) => `In shade until ${time}`,
  inShadeUntilSunset: 'In shade until sunset',
  inShadeAllDay: 'In shade all day',
  nightUntil: (time: string) => `Night until ${time}`,
  night: 'Night',
  sunTimesUnknown: 'Sun times unknown',
  sunLoading: 'Sun …',
  sun: 'Sun',
  noSun: 'No sun on this day',
  heightsMissing: 'The height data for this place is missing.',
  now: 'Now',
  timeOfDay: 'Time of day',
  earlier: 'Earlier',
  later: 'Later',
  showDetails: 'Show details',
  sunInTotal: 'Sun in total',
  dayLength: 'Day length',
  sunHeight: 'Sun height',
  direction: 'Direction',
  sunrise: 'Sunrise',
  sunset: 'Sunset',
  firstLight: 'First light',
  lastLight: 'Last light',
  noneThisDay: 'none this day',
  allDay: { above: 'Sun above the horizon all day', below: 'Sun below the horizon all day' },
  timeZone: 'Time zone',
  date: 'Date',
  time: 'Time',
  ok: 'OK',
  month: 'Month',
  year: 'Year',
  previousMonth: 'Previous month',
  nextMonth: 'Next month',
  hour: 'Hour',
  minute: 'Minute',
  increase: (name: string) => `${name} up`,
  decrease: (name: string) => `${name} down`,
  wholeClock: 'From 00:00 to 23:59',
  hint: ['Drag the map to choose a place.', 'Drag the sun to choose the time.'],
  gotIt: 'Got it',
  offline: 'You are offline. Map tiles may be missing.',
  slowed: 'Loading slowed to spare the free map servers.',
  search: 'Search',
  searchPlaces: 'Search places',
  searchHere: 'Search places or coordinates',
  clear: 'Clear',
  searching: 'Searching…',
  searchOffline: 'Offline · showing saved places',
  searchUnavailable: 'Search unavailable · showing saved places',
  nothingFound: 'No places found',
  /** For a screen reader, which would not hear the list come. */
  placesFound: (count: number) => (count === 1 ? '1 place found' : `${count} places found`),
  recent: 'Recent',
  typedCoordinates: 'coordinates',
  typedText: 'search',
  /** FIND-4 */
  distance: (metres: number) => {
    const [tens, tenths] = [halfUp(metres / 10), halfUp(metres / 100)];
    if (tens < 100) return `${tens * 10} m`;
    return tenths < 100 ? `${(tenths / 10).toFixed(1)} km` : `${halfUp(metres / 1000)} km`;
  },
  settings: 'Settings',
  back: 'Back',
  close: 'Close',
  cancel: 'Cancel',
  offlineMaps: 'Offline maps',
  offlineMapsAre: 'Download areas to use without a connection',
  downloadArea: 'Download visible area',
  /** REG-3 */
  cost: ({ name, widthKm, heightKm, bytes, minutes }: Cost) => {
    const [width, height] = [widthKm, heightKm].map((km) => km.toFixed(1));
    return `${name}, ${width} × ${height} km, about ${mebibytes(bytes / 2 ** 20)}, about ${minutes} min`;
  },
  notOffered: {
    added: 'Added to the list below.',
    'too large': 'Zoom in to map zoom 11 or more to download an area',
    'across 180°': 'Areas across the 180° meridian cannot be downloaded',
  },
  regions: 'Regions',
  noRegions: 'No offline regions yet',
  /** REG-6. The date is `2026-12-29`. */
  regionStates: {
    waiting: () => 'Waiting',
    downloading: ({ percent }: Region) => `Downloading ${percent} %`,
    'no network': ({ percent }: Region) => `Incomplete (${percent} %) · waiting for network`,
    'no storage': ({ percent }: Region) => `Incomplete (${percent} %) · waiting for storage`,
    'no server': ({ percent }: Region) => `Incomplete (${percent} %) · waiting for the server`,
    paused: () => 'Paused · open Sunshine to continue',
    complete: ({ bytes = 0 }: Region, date: string) => `${date} · ${mebibytes(bytes / 2 ** 20)}`,
  } satisfies Record<RegionState, (region: Region, date: string) => string>,
  renameRegion: 'Rename region',
  nameOfRegion: 'Name of the region',
  save: 'Save',
  deleteRegion: 'Delete region',
  deleteQuestion: (name: string) => `Delete the offline region ${name}?`,
  delete: 'Delete',
  mapTiles: 'Map tiles',
  elevationTiles: 'Elevation tiles',
  winterTiles: 'Swiss winter map',
  notInRegions: 'Regions hold OpenTopoMap, but no Swiss winter map and no ski routes.',
  display: 'Display',
  coordinates: 'Coordinates',
  keepScreenOn: 'Keep screen on',
  startAt: 'Start at',
  overlayOpacity: 'Overlay opacity',
  percent: (percent: number) => `${percent} %`,
  calculation: 'Calculation',
  shadeResolution: 'Shade resolution',
  customResolution: 'Custom resolution',
  cellSize: 'Cell size',
  points: (size: number) => `${size} pt`,
  timeStep: 'Time step',
  minutes: (minutes: number) => `${minutes} min`,
  storage: 'Storage',
  browsedTilesLimit: 'Browsed tiles limit',
  forEach: (limit: string) => `${limit} for each kind of tile`,
  clearBrowsedTiles: 'Clear browsed tiles',
  cleared: 'Browsed tiles cleared',
  notCleared: 'Browsed tiles could not be cleared',
  notClearable: 'Not available while a region is downloading',
  reuseSearches: 'Reuse searches for',
  clearSavedPlaces: 'Clear saved places',
  placesCleared: 'Saved places cleared',
  placesNotCleared: 'Saved places could not be cleared. Try again.',
  debug: 'Debug',
  timings: 'Timings',
  tiles: 'Tiles',
  dayState: 'Day state',
  agreementCheck: 'Agreement check',
  about: 'About',
  version: (version: string) => `Sunshine ${version}`,
  sources: 'Sources and licences',
  icons: 'Icons: Material Symbols (Apache License 2.0)',
  font: 'Font: Atkinson Hyperlegible Next and Mono (SIL Open Font License 1.1)',
  notices: 'Open-source licences',
  longestPause: 'Longest pause',
  milliseconds: (ms: number) => `${Math.round(ms)} ms`,
  horizonTime: 'Horizon (tiles)',
  workMilliseconds: (ms: number, tiles: number) => `${Math.round(ms)} (${Math.round(tiles)}) ms`,
  sunPeriods: 'Sun periods',
  overlayTime: 'Overlay (tiles)',
  wholeDay: 'Whole day',
  seconds: (ms: number) => `${Math.round(ms / 1000)} s`,
  tilesRead: 'Tiles',
  forHeight: 'height',
  forOverlay: 'overlay',
  forHorizon: 'horizon',
  fromNetwork: 'network',
  fromStorage: 'storage',
  fromNetworkOrCache: 'network/cache',
  fromMemory: 'memory',
  unavailable: 'unavailable',
  memoryUsed: 'memory used',
  mebibytes,
  stepsReady: 'Steps ready',
  of: (part: number, all: number) => `${part} of ${all}`,
  cellAndStep: 'Cell and step',
  resolution: (cellPt: number, minutes: number) => `${cellPt} pt, ${minutes} min`,
  areaAndZoom: 'Area and zoom',
  area: (width: number, height: number, zoom: number) => `${width} × ${height} km, ${zoom.toFixed(1)}`,
  cellsReused: 'Cells reused',
  keptDays: 'Kept days',
  agreement: 'Agreement',
  /** Rounded down, so that 100 % means every one. */
  agreeing: (part: number, all: number) => `${(Math.floor((1000 * part) / all) / 10).toFixed(1)} % of ${all}`,
};

/** A value as `format` writes it, or that it is loading or unknown (PRIN-2). */
export const textOf = <T>(result: Result<T>, format: (value: T) => string): string =>
  result.kind === 'known' ? format(result.value) : texts[result.kind];

/** CFG-3 */
export const licence: LinkText = { text: 'Licence: Apache-2.0', to: 'https://www.apache.org/licenses/LICENSE-2.0' };

/** SRC-2, for the map's information card and for the page with the sources. */
const swisstopo: LinkText = { text: 'swisstopo', to: 'https://www.swisstopo.admin.ch' };
export const imageSources: Readonly<Record<ImageSource, LineText>> = {
  openTopoMap: [
    'Map data: © ',
    { text: 'OpenStreetMap', to: 'https://www.openstreetmap.org/copyright' },
    ' contributors, SRTM | Map style: © ',
    { text: 'OpenTopoMap', to: 'https://opentopomap.org' },
    ' ',
    ['(', { text: 'CC-BY-SA', to: 'https://creativecommons.org/licenses/by-sa/3.0/' }, ')'],
  ],
  winter: ['Swiss winter map: © ', swisstopo],
  routes: ['Ski routes: © ', swisstopo, ', ', { text: 'Swiss Alpine Club SAC', to: 'https://www.sac-cas.ch' }],
};
export const elevationSources: LineText = [
  'Elevation: © ',
  { text: 'Mapterhorn', to: 'https://mapterhorn.com/attribution/' },
  ' and its sources',
];
export const searchSources: LineText = [
  'Search: ',
  { text: 'Photon', to: 'https://photon.komoot.io' },
  ' by komoot, © ',
  { text: 'OpenStreetMap', to: 'https://www.openstreetmap.org/copyright' },
  ' contributors',
];
