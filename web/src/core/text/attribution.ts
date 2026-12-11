/**
 * ABOUT-1's two attribution lines with their links, the one source of the map's attribution card,
 * the first-run hint (UI-20) and the About section's lines (ABOUT-2).
 */

/** A run of a line's text; a link where it has an address. */
export interface TextRun {
  readonly text: string;
  readonly href?: string;
}

/** A line in parts: a line that does not fit breaks between its parts first (UI-50: after the `|`). */
export type AttributionLine = readonly (readonly TextRun[])[];

export const MAP_ATTRIBUTION: AttributionLine = [
  [
    { text: 'Map data: © ' },
    { text: 'OpenStreetMap', href: 'https://www.openstreetmap.org/copyright' },
    { text: ' contributors, SRTM |' },
  ],
  [
    { text: 'Map style: © ' },
    { text: 'OpenTopoMap', href: 'https://opentopomap.org' },
    { text: ' (' },
    { text: 'CC-BY-SA', href: 'https://creativecommons.org/licenses/by-sa/3.0/' },
    { text: ')' },
  ],
];

export const ELEVATION_ATTRIBUTION: AttributionLine = [
  [
    { text: 'Elevation: © ' },
    { text: 'Mapterhorn', href: 'https://mapterhorn.com/attribution/' },
    { text: ' and its sources' },
  ],
];

/** ABOUT-1: the two lines, in order. */
export const ATTRIBUTION_LINES: readonly AttributionLine[] = [MAP_ATTRIBUTION, ELEVATION_ATTRIBUTION];

/** A line's text as one string: its parts joined by a space. */
export function lineText(line: AttributionLine): string {
  return line.map((part) => part.map((run) => run.text).join('')).join(' ');
}
