// About, the last section of `Settings`: the version, the licence, the attributions and the credits, in
// the order of CFG-3 (CFG-3, SRC-2; D4.11, D8 decisions 1 and 9). Each attribution line is one link to
// its first address (SRC-2); the licence line links its name to the licence text. Links open in a new
// tab and leave the app as it was (VIEW-2, SITE-3). `Open-source licences` opens the dialog of the
// notices (`LicencesDialog.tsx`).

import type { JSX } from 'preact';
import { useApp } from '../look/context.ts';
import { Link } from '../look/controls.tsx';

/** D8 decision 1; the `version` of `web/package.json`. */
const VERSION = '0.2.0';

const LINE_STYLE = { margin: '0.5rem 0' } as const;

export function About(): JSX.Element {
  const { router } = useApp();
  return (
    <>
      <p data-testid="about-version" style={LINE_STYLE}>{`Sunshine ${VERSION}`}</p>
      <p data-testid="about-licence" style={LINE_STYLE}>
        {'Licence: '}
        <Link href="https://www.apache.org/licenses/LICENSE-2.0">{'Apache-2.0'}</Link>
      </p>
      <p data-testid="about-map-attribution" style={LINE_STYLE}>
        <Link href="https://www.openstreetmap.org/copyright">
          {'Map data: © OpenStreetMap contributors, SRTM | Map style: © OpenTopoMap (CC-BY-SA)'}
        </Link>
      </p>
      <p data-testid="about-elevation-attribution" style={LINE_STYLE}>
        <Link href="https://mapterhorn.com/attribution/">{'Elevation: © Mapterhorn and its sources'}</Link>
      </p>
      <p data-testid="about-search-attribution" style={LINE_STYLE}>
        <Link href="https://photon.komoot.io/">{'Search: Photon by komoot, © OpenStreetMap contributors'}</Link>
      </p>
      <p data-testid="about-icons" style={LINE_STYLE}>
        {'Icons: Material Symbols (Apache License 2.0)'}
      </p>
      <p data-testid="about-font" style={LINE_STYLE}>
        {'Font: Atkinson Hyperlegible Next and Mono (SIL Open Font License 1.1)'}
      </p>
      <button
        type="button"
        class="switch"
        data-testid="about-open-source-licences"
        onClick={() => router.openDialog('licences-dialog')}
      >
        <span class="switch-label">{'Open-source licences'}</span>
      </button>
    </>
  );
}
