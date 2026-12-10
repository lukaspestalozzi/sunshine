/**
 * A launch (UI-8, WEB-9): every page load builds the app anew on the map screen. In mode `works`
 * (e2e only, STEPS.md 6.16) no screen is shown; only the works run.
 */
import { render } from 'preact';
import type { Ports } from '../ports';
import { App } from '../ui/App';
import { createOverlayPainter } from '../ui/map/overlay-painter';
import { scheduleEffectsAsWork } from '../ui/scheduling';
import type { App as AppState } from './app';
import { createApp } from './app';
import { metresPerPt, offsetFromCentre, positionAtOffset } from './camera';
import { createNetworkService } from '../services/net/network';
import { packagedWebpDecoder } from '../services/tiles/webp-decoder';
import { createWorks } from './works';

export function startApp(ports: Ports, root: HTMLElement): AppState | null {
  if (ports.mode === 'works') {
    // STEPS.md 6.16: only the works, on their own network service.
    ports.probe.provide({
      measureWork: createWorks({
        network: createNetworkService({ clock: ports.clock, transport: ports.transport }),
        decoder: packagedWebpDecoder(ports.work, 'works: decode'),
        zone: ports.platform.timeZone(),
      }),
    });
    ports.probe.ready();
    return null;
  }
  scheduleEffectsAsWork(ports.work);
  const app = createApp(ports);
  app.map.overlayPainter.value = createOverlayPainter(
    () => app.sunShade.state.peek().shown,
    (width, height) => Object.assign(document.createElement('canvas'), { width, height }),
    (result, ms) => app.sunShade.pictureMade(result, ms),
  );
  render(<App app={app} />, root);
  if (ports.probe.active) {
    provideShellHandles(app, root);
    // The works also run beside a running app (STEPS.md 6.16), on its network service.
    app.ports.probe.provide({
      measureWork: createWorks({
        network: app.network,
        decoder: packagedWebpDecoder(ports.work, 'works: decode'),
        zone: app.timeZone,
      }),
    });
  }
  ports.probe.ready();
  return app;
}

/** The shell's answers to the seam until the map feature registers its own (architecture section 5). */
function provideShellHandles(app: AppState, root: HTMLElement): void {
  const mapCentre = () => {
    const map = root.querySelector('[data-testid="map"]');
    const r = map?.getBoundingClientRect() ?? { left: 0, top: 0, width: window.innerWidth, height: window.innerHeight };
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  };
  app.ports.probe.provide({
    camera: () => {
      const { lat, lon, zoom } = app.camera.peek();
      return { lat, lon, zoom, bearing: 0, tilt: 0 };
    },
    project: (at) => {
      const c = mapCentre();
      const d = offsetFromCentre(app.camera.peek(), at);
      return { x: c.x + d.x, y: c.y + d.y };
    },
    unproject: (p) => {
      const c = mapCentre();
      return positionAtOffset(app.camera.peek(), p.x - c.x, p.y - c.y);
    },
    metresPerPt: (lat) => metresPerPt(app.camera.peek().zoom, lat),
    overlayOpacity: () => app.settings.peek().overlayOpacityPercent / 100,
  });
}
