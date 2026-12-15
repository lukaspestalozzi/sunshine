// The shell (VIEW-1, VIEW-3, VIEW-4, SITE-4; D4.11). The map screen is always there; each open page lies
// above it and fills the window. What a page covers is hidden and inert, and stays in place, so that it
// is as it was when the user comes back: the camera, the time, a typed text (VIEW-3, VIEW-4). Escape goes
// one level back: it closes the dialog, else the page (SITE-4). Page transitions are immediate (LOOK-4
// allows them and requires none).
//
// The style entry is `look/base.css`, linked by `index.html`. While the bundled faces load the app is
// busy, so that the harness reads text that is drawn in them.

import type { JSX } from 'preact';
import { useLayoutEffect } from 'preact/hooks';
import type { OpenPage } from '../state/router.ts';
import { MapScreen } from './chrome/MapScreen.tsx';
import { useApp } from './look/context.ts';
import { CustomResolutionPage } from './pages/CustomResolutionPage.tsx';
import { SearchPage } from './pages/SearchPage.tsx';
import { SettingsPage } from './pages/SettingsPage.tsx';

function PageOf(props: { page: OpenPage }): JSX.Element {
  switch (props.page) {
    case 'settings':
      return <SettingsPage />;
    case 'custom-resolution':
      return <CustomResolutionPage />;
    case 'search':
      return <SearchPage />;
  }
}

/** The attributes of a layer that another one covers: hidden and inert. */
function covered(on: boolean): Record<string, unknown> {
  return on ? { 'data-covered': '', inert: true, 'aria-hidden': 'true' } : {};
}

export function App(): JSX.Element {
  const { router, platform } = useApp();
  const top = router.page.value;
  const pages: readonly OpenPage[] = router.pages?.value ?? (top === 'map' ? [] : [top]);

  useLayoutEffect(() => {
    // The faces of the text, the marks of coordinates among them (LOOK-2), are loaded at once; the app is
    // busy until every face that the page has asked for so far has arrived.
    const fonts = document.fonts;
    if (fonts === undefined) return;
    void platform.busy
      .during(
        'fonts',
        fonts
          .load('1rem "Atkinson Hyperlegible Next"', 'Sunshine 46°49′05.5″')
          .then(() => fonts.ready)
          .then(() => undefined),
      )
      .catch(() => undefined);
  }, []);

  useLayoutEffect(() => {
    // Escape: one level back (SITE-4). On the map with nothing open it does nothing here: the map's own
    // keys are the map's.
    const onKey = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      if (router.dialog.value === null && router.page.value === 'map') return;
      event.preventDefault();
      router.back();
    };
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  }, []);

  return (
    <>
      <div class="layer" {...covered(pages.length > 0)}>
        <MapScreen />
      </div>
      {pages.map((page, i) => (
        <div key={page} class="layer" {...covered(i < pages.length - 1)}>
          <PageOf page={page} />
        </div>
      ))}
    </>
  );
}
