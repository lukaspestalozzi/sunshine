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
  longestPause: (ms: number) => `Longest pause ${ms} ms`,
};

/** SRC-2, for the map's information card and for About. */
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
