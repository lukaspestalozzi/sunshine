/**
 * The screens (UI-1): the map screen, always mounted so that its state, its canvases and the tiles
 * it drew stay as they were (UI-3, UI-9), and the open pages over it, each filling the window. Only
 * the top of the stack is shown; a page under it stays mounted, so that it keeps its scroll position
 * (SET-2).
 */
import { useEffect } from 'preact/hooks';
import type { App as AppState } from '../app/app';
import type { Page } from '../app/navigation';
import { AppContext, useApp } from './context';
import { CustomResolutionPage, SearchPage, SettingsPage } from './pages/Pages';
import { useScreenFocus } from './pages/screen-focus';
import { MapScreen } from './shell/MapScreen';

const PAGES: Readonly<Record<Page, (props: { hidden: boolean }) => preact.JSX.Element>> = {
  settings: SettingsPage,
  'custom-resolution': CustomResolutionPage,
  search: SearchPage,
};

/** The screen shown now: the top page, else the map screen. */
function shownScreen(): Element | null {
  const pages = [...document.querySelectorAll('#app .page:not([hidden])')];
  return pages.at(-1) ?? document.querySelector('#app .map-screen');
}

function Screens() {
  const stack = useApp().navigation.stack.value;
  useScreenFocus(stack.length, shownScreen);
  return (
    <>
      <MapScreen hidden={stack.length > 0} />
      {stack.map((page, i) => {
        const PageComponent = PAGES[page];
        return <PageComponent key={page} hidden={i !== stack.length - 1} />;
      })}
    </>
  );
}

export function App({ app }: { app: AppState }) {
  useEffect(() => {
    // WEB-11: Escape closes an open dialog (the dialog itself does that), or else the open page.
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      if (document.querySelector('dialog[open]') !== null) return;
      if (app.navigation.stack.peek().length === 0) return;
      event.preventDefault();
      app.navigation.back();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [app]);
  return (
    <AppContext.Provider value={app}>
      <Screens />
    </AppContext.Provider>
  );
}
