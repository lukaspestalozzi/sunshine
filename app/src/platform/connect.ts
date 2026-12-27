import { signal } from '@preact/signals';
import type { Port } from './port';
import {
  fetchTile,
  followShellNetwork,
  followShellTimeZone,
  followShellWindow,
  messageTiles,
  shellKeptTiles,
  shellPickers,
  shellTrail,
  tellShell,
} from './shell';
import { website } from './website';

/** The port of the platform that the page runs on. */
export function connect(): Port {
  if (!window.sunshineWindow) return website();
  followShellWindow();
  const get = window.sunshineTiles ? messageTiles(window.sunshineTiles) : fetchTile;
  if (!window.sunshineStart) throw new Error('The shell says nothing about the start');
  const { settings, ...start } = window.sunshineStart;
  return {
    tile: (source, z, x, y, signal) => get(`${source}/${z}/${x}/${y}`, signal),
    start,
    keep: (state) => tellShell('sunshineState', state),
    settings,
    keepSettings: (text) => tellShell('sunshineSettings', text),
    trail: shellTrail(),
    keptTiles: shellKeptTiles,
    keepScreenOn: (isOn) => tellShell('sunshineScreenOn', String(isOn)),
    timeZone: followShellTimeZone(),
    pickers: shellPickers,
    isOnline: followShellNetwork(),
    isSlowed: signal(false),
  };
}
