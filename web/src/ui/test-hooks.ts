// The test hooks of SEAMS.md (window.__sunshineTest): read-only views of the app's state for the
// step definitions, `setCamera` for arrangements, and `timed` for the CI timings of PERF-1. They
// change nothing the user sees.

import { computeProfile } from '../core/horizon';
import { sunEvents, sunPosition } from '../core/sun';
import { stateAt, stripStates } from '../core/sunshine';
import type { Terrain } from '../core/terrain';
import { dayContaining, steps } from '../core/time';
import type { App } from '../app/app';
import { elevationReadLog } from '../app/debug';
import { altitudeIfHeld } from '../engine/altitude';
import { PortProvider, TileClient } from '../engine/tile-client';
import type { SearchService } from '../app/search';
import type { MapScreen } from './map-screen';
import { mapTileLimiter } from './map-view';
import type { StepState } from './overlay-contract';

/** A real clock: the page's own clock is the tests' simulated one (SEAMS.md 2). */
function realNow(): number {
  const pw = (globalThis as unknown as { __pwClock?: { builtins?: { performance?: Performance } } }).__pwClock;
  const perf = pw?.builtins?.performance;
  return perf ? perf.now() : performance.now();
}

/** A terrain over a tile client whose tiles of one zoom are unavailable (PERF-5's comparison). */
function withoutZoom(base: TileClient, zoom: number): Terrain {
  return {
    usesTiles: true,
    tilesFor: (z, lat, lon) => base.tilesFor(z, lat, lon),
    load: (keys) => base.load(keys.filter((k) => !k.startsWith(`${zoom}/`))),
    heightAt: (z, lat, lon) => (z === zoom ? null : base.heightAt(z, lat, lon)),
    heightAtMerc: (z, mx, my, wanted) => (z === zoom ? NaN : base.heightAtMerc(z, mx, my, wanted)),
    missingBetween: (z, mx0, my0, mx1, my1) => z === zoom || base.missingBetween(z, mx0, my0, mx1, my1),
  };
}

export function installTestHooks(app: App, screen: MapScreen, search: SearchService, ready: () => boolean): void {
  // The start view is the first camera move, shown at once (UI-8: no animation at launch).
  const moves = { start: Date.now(), end: Date.now(), frames: 1, moving: false, any: true };
  screen.map.on('movestart', () => {
    moves.start = Date.now();
    moves.end = moves.start;
    moves.frames = 0;
    moves.moving = true;
    moves.any = true;
  });
  screen.map.on('move', () => {
    moves.frames++;
    moves.end = Date.now();
  });
  screen.map.on('moveend', () => {
    moves.end = Date.now();
    moves.moving = false;
  });

  let timingClient: TileClient | null = null;
  const client = () => {
    if (!timingClient && screen.elevation) timingClient = new TileClient(new PortProvider(screen.elevation.connect()), { maxTiles: 64 });
    return timingClient;
  };

  const timed = async (name: string): Promise<number> => {
    const c = screen.camera();
    const t = app.selectedTime;
    const day = dayContaining(t, app.zone);
    const profile = screen.point.profile;
    switch (name) {
      case 'the altitude at the crosshair': {
        const el = screen.elevation;
        if (!el) throw new Error('no elevation tiles');
        const t0 = realNow();
        altitudeIfHeld(el.client, c.lat, c.lon);
        return realNow() - t0;
      }
      case 'the sun position, events and day length for a new time or location': {
        const t0 = realNow();
        sunPosition(c.lat, c.lon, t);
        sunEvents(c.lat, c.lon, day);
        return realNow() - t0;
      }
      case 'the sunshine state at the crosshair at a newly selected time': {
        const t0 = realNow();
        stateAt(profile, c.lat, c.lon, t + 60_000);
        return realNow() - t0;
      }
      case "the colours of the day's 288 strip steps from the crosshair's horizon": {
        const st = steps(day, 5);
        const t0 = realNow();
        stripStates(profile, c.lat, c.lon, st);
        return realNow() - t0;
      }
      case "an update of the strip's steps": {
        const st = screen.tape.steps;
        const states: StepState[] = stripStates(profile, c.lat, c.lon, st);
        states[Math.floor(states.length / 2)] = states[Math.floor(states.length / 2)] === 'sun' ? 'shade' : 'sun';
        const t0 = realNow();
        screen.tape.setStates(states);
        screen.tape.draw();
        const dt = realNow() - t0;
        screen.render();
        return dt;
      }
      case 'the horizon at the crosshair':
      case 'the horizon at the crosshair with the elevation tiles of zoom 10 unavailable': {
        const tc = client();
        if (!tc) throw new Error('no elevation tiles');
        const terrain = name === 'the horizon at the crosshair' ? tc : withoutZoom(tc, 10);
        tc.beginComputation();
        const t0 = realNow();
        try {
          await computeProfile(terrain, c.lat, c.lon, { now: realNow });
        } finally {
          tc.endComputation();
        }
        return realNow() - t0;
      }
      default: {
        const o = screen.overlay as unknown as { timed?: (n: string) => Promise<number> };
        if (o.timed) return o.timed(name);
        throw new Error(`unknown timed computation "${name}"`);
      }
    }
  };

  (window as unknown as { __sunshineTest: unknown }).__sunshineTest = {
    firstFrameShown: ready,
    camera: () => {
      const cam = screen.camera();
      return { lat: cam.lat, lon: cam.lon, zoom: cam.zoom, bearing: screen.map.getBearing(), pitch: screen.map.getPitch() };
    },
    setCamera: (lat: number, lon: number, zoom: number) => screen.jumpTo(lat, lon, zoom, false),
    lastCameraMove: () => (moves.any ? { start: moves.start, end: moves.end, frames: moves.frames } : null),
    mapTilesDrawn: () => screen.view.tilesDrawn(),
    elevationTileReads: () => elevationReadLog.map((r) => r.key),
    activity: () => ({
      // Waiting for a server's answer is not computing (SEAMS.md 3): the steps see the requests.
      computing:
        ((screen.point.horizonStatus === 'computing' || screen.point.altitude.kind === 'loading') && (screen.elevationAdapter?.inFlight ?? 0) === 0) ||
        moves.moving ||
        screen.overlay.computing(),
      backgroundDay: screen.overlay.backgroundDay(),
      agreementCheck: screen.overlay.agreementCheck(),
      held: (screen.elevationAdapter?.held ?? false) || mapTileLimiter.held,
    }),
    timed,
    /** Diagnostics of the request limiters (not used by the steps). */
    limits: () => {
      const l = mapTileLimiter as unknown as { active: number; waiting: number; slowed: boolean; starts: number[] };
      const ad = screen.elevationAdapter as unknown as { inFlight: number; source?: { limiter: { active: number; waiting: number } } } | null;
      return {
        map: { active: l.active, waiting: l.waiting, slowed: l.slowed, starts: l.starts.length },
        slowed: app.slowed,
        search: search.busy,
        elevation: ad ? { inFlight: ad.inFlight, active: ad.source?.limiter.active, waiting: ad.source?.limiter.waiting, starts: (ad.source?.limiter as unknown as { starts: number[] } | undefined)?.starts.length } : null,
        horizon: screen.point.horizonStatus,
        altitude: screen.point.altitude.kind,
      };
    },
  };
}
