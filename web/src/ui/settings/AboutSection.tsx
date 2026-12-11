/**
 * The About section (ABOUT-2, ABOUT-4, UI-27): exactly seven lines, one row each. A line that opens
 * an address is a link, underlined, that opens in a new tab (WEB-16) and keeps the `Referer`
 * (NET-2: `noopener` only); the others are plain text.
 */
import { ELEVATION_ATTRIBUTION, MAP_ATTRIBUTION, lineText } from '../../core/text/attribution';
import { useApp } from '../context';
import { SectionHeading } from './entries';

interface AboutLine {
  readonly testId: string;
  readonly text: string;
  readonly href?: string;
}

/** ABOUT-1's two lines, as the About section writes them: each line one link (ABOUT-2). */
export const MAP_ATTRIBUTION_LINE = lineText(MAP_ATTRIBUTION);
export const ELEVATION_ATTRIBUTION_LINE = lineText(ELEVATION_ATTRIBUTION);
export const SEARCH_ATTRIBUTION_LINE = 'Search: Photon by komoot, © OpenStreetMap contributors';

export function aboutLines(versionName: string): readonly AboutLine[] {
  return [
    { testId: 'about-version', text: `Sunshine ${versionName}` },
    { testId: 'about-licence', text: 'Licence: Apache-2.0', href: 'https://www.apache.org/licenses/LICENSE-2.0' },
    { testId: 'about-map-attribution', text: MAP_ATTRIBUTION_LINE, href: 'https://www.openstreetmap.org/copyright' },
    {
      testId: 'about-elevation-attribution',
      text: ELEVATION_ATTRIBUTION_LINE,
      href: 'https://mapterhorn.com/attribution/',
    },
    { testId: 'about-search-attribution', text: SEARCH_ATTRIBUTION_LINE, href: 'https://photon.komoot.io/' },
    { testId: 'about-icons', text: 'Icons: Material Symbols (Apache License 2.0)' },
    { testId: 'about-font', text: 'Font: Atkinson Hyperlegible Next and Mono (SIL Open Font License 1.1)' },
  ];
}

export function AboutSection() {
  const { ports } = useApp();
  return (
    <>
      <SectionHeading id="settings-section-about">About</SectionHeading>
      {aboutLines(ports.platform.versionName).map((line) =>
        line.href === undefined ? (
          <p key={line.testId} class="about-line" data-testid={line.testId}>
            {line.text}
          </p>
        ) : (
          <a
            key={line.testId}
            class="about-line about-link"
            data-testid={line.testId}
            href={line.href}
            target="_blank"
            rel="noopener"
          >
            {line.text}
          </a>
        ),
      )}
    </>
  );
}
