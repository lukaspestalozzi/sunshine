// The shell: the map screen, or the page that is open in its place (VIEW-1; D4.11). A stub of
// package 04; package 18 writes the shell.

import type { JSX } from 'preact';
import { MapScreen } from './chrome/MapScreen.tsx';
import { useApp } from './look/context.ts';
import { CustomResolutionPage } from './pages/CustomResolutionPage.tsx';
import { SearchPage } from './pages/SearchPage.tsx';
import { SettingsPage } from './pages/SettingsPage.tsx';
import './look/tokens.css';
import './look/base.css';

export function App(): JSX.Element {
  const { router } = useApp();
  switch (router.page.value) {
    case 'settings':
      return <SettingsPage />;
    case 'custom-resolution':
      return <CustomResolutionPage />;
    case 'search':
      return <SearchPage />;
    default:
      return <MapScreen />;
  }
}
