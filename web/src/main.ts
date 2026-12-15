// The page's entry (D2, D4.5): it creates the platform, composes the app and shows it. In the works
// mode of the harness (D6.3, D9 gap 12) the same services are composed and no user interface is
// mounted: only the hook's works run.

import { h, render } from 'preact';
import { composeApp } from './app/compose.ts';
import { createPlatform } from './platform/index.ts';
import { App } from './ui/App.tsx';
import { AppProvider } from './ui/look/context.ts';

const platform = createPlatform({
  // The bundler finds the worker's entry in this expression only.
  spawnWorker: () => new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' }),
});
const ctx = composeApp(platform);

if (platform.seed?.mode !== 'works') {
  const root = document.getElementById('app');
  if (root === null) throw new Error('the page has no element with the id "app"');
  render(h(AppProvider, { value: ctx }, h(App, {})), root);
}
