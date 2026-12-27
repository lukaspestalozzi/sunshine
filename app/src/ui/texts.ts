/** A part of a line that links to an address. */
export interface LinkText {
  readonly text: string;
  readonly to: string;
}

/** Every text of the app, in the words of the spec and the design. */
export const texts = {
  map: 'Map',
  attribution: '© OpenStreetMap, OpenTopoMap, Mapterhorn',
  mapInformation: 'Map information',
  zoomIn: 'Zoom in',
  zoomOut: 'Zoom out',
  altitude: 'Altitude',
  metres: (metres: number) => `${Math.round(metres)} m`,
  loading: '…',
  unknown: 'unknown',
  offline: 'You are offline. Map tiles may be missing.',
  slowed: 'Loading slowed to spare the free map servers.',
  settings: 'Settings',
  back: 'Back',
  close: 'Close',
  cancel: 'Cancel',
  display: 'Display',
  coordinates: 'Coordinates',
  keepScreenOn: 'Keep screen on',
  startAt: 'Start at',
  storage: 'Storage',
  browsedTilesLimit: 'Browsed tiles limit',
  forEach: (limit: string) => `${limit} each for map and elevation`,
  clearBrowsedTiles: 'Clear browsed tiles',
  cleared: 'Browsed tiles cleared',
  notCleared: 'Browsed tiles could not be cleared',
  debug: 'Debug',
  timings: 'Timings',
  tiles: 'Tiles',
  about: 'About',
  version: (version: string) => `Sunshine ${version}`,
  sources: 'Sources and licences',
  icons: 'Icons: Material Symbols (Apache License 2.0)',
  font: 'Font: Atkinson Hyperlegible Next and Mono (SIL Open Font License 1.1)',
  notices: 'Open-source licences',
  longestPause: 'Longest pause',
  milliseconds: (ms: number) => `${Math.round(ms)} ms`,
  heightTiles: 'Height tiles',
  fromNetwork: 'network',
  fromStorage: 'storage',
  fromNetworkOrCache: 'network or cache',
  fromMemory: 'memory',
  unavailable: 'unavailable',
  memoryUsed: 'memory used',
  mebibytes: (mebibytes: number) => `${Math.round(mebibytes)} MiB`,
};

/** CFG-3 */
export const licence: LinkText = { text: 'Licence: Apache-2.0', to: 'https://www.apache.org/licenses/LICENSE-2.0' };

/** SRC-2, for the map's information card and for the page with the sources. */
export const mapSources: readonly (string | LinkText)[] = [
  'Map data: © ',
  { text: 'OpenStreetMap', to: 'https://www.openstreetmap.org/copyright' },
  ' contributors, SRTM | Map style: © ',
  { text: 'OpenTopoMap', to: 'https://opentopomap.org' },
  ' (',
  { text: 'CC-BY-SA', to: 'https://creativecommons.org/licenses/by-sa/3.0/' },
  ')',
];
export const elevationSources: readonly (string | LinkText)[] = [
  'Elevation: © ',
  { text: 'Mapterhorn', to: 'https://mapterhorn.com/attribution/' },
  ' and its sources',
];
