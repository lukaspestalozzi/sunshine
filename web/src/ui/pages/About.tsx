// About: the version, the licence, the attributions and the credits (CFG-3, SRC-2; D4.11, D8
// decisions 1 and 9). A stub of package 04: every line with its text and its link; package 22
// writes it.

import type { JSX } from 'preact';
import { useApp } from '../look/context.ts';

/** D8 decision 1; the `version` of `web/package.json`. */
const VERSION = '0.2.0';

function Link(props: { href: string; text: string }): JSX.Element {
  return (
    <a href={props.href} target="_blank" rel="noopener">
      {props.text}
    </a>
  );
}

export function About(): JSX.Element {
  const { router } = useApp();
  return (
    <>
      <p data-testid="about-version">{`Sunshine ${VERSION}`}</p>
      <p data-testid="about-licence">
        {'Licence: '}
        <Link href="https://www.apache.org/licenses/LICENSE-2.0" text="Apache-2.0" />
      </p>
      <p data-testid="about-map-attribution">
        <Link
          href="https://www.openstreetmap.org/copyright"
          text="Map data: © OpenStreetMap contributors, SRTM | Map style: © OpenTopoMap (CC-BY-SA)"
        />
      </p>
      <p data-testid="about-elevation-attribution">
        <Link href="https://mapterhorn.com/attribution/" text="Elevation: © Mapterhorn and its sources" />
      </p>
      <p data-testid="about-search-attribution">
        <Link href="https://photon.komoot.io/" text="Search: Photon by komoot, © OpenStreetMap contributors" />
      </p>
      <p data-testid="about-icons">{'Icons: Material Symbols (Apache License 2.0)'}</p>
      <p data-testid="about-font">{'Font: Atkinson Hyperlegible Next and Mono (SIL Open Font License 1.1)'}</p>
      <button
        type="button"
        data-testid="about-open-source-licences"
        onClick={() => router.openDialog('licences-dialog')}
      >
        {'Open-source licences'}
      </button>
    </>
  );
}
