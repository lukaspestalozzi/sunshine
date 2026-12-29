import { signal } from '@preact/signals';
import { textOf } from './gate';
import type { Port } from './port';
import {
  fetchFromShell,
  followShellKeyboard,
  followShellNetwork,
  followShellReader,
  followShellTimeZone,
  followShellWindow,
  messageShell,
  shellKeptTiles,
  shellLocator,
  shellPickers,
  shellShelves,
  shellTrail,
  tellShell,
} from './shell';
import { website } from './website';

/** The port of the platform that the page runs on. */
export function connect(): Port {
  if (!window.sunshineWindow) return website();
  followShellWindow();
  const ask = window.sunshineAsk ? messageShell(window.sunshineAsk) : fetchFromShell;
  if (!window.sunshineStart) throw new Error('The shell says nothing about the start');
  const { settings, ...start } = window.sunshineStart;
  return {
    tile: (source, z, x, y, signal) => ask(`tiles/${source}/${z}/${x}/${y}`, signal),
    search: async (question, signal) => textOf(await ask(`search?${question}`, signal)),
    shelves: shellShelves(ask),
    start,
    keep: (state) => tellShell('sunshineState', state),
    settings,
    keepSettings: (text) => tellShell('sunshineSettings', text),
    trail: shellTrail(),
    keyboard: followShellKeyboard(),
    keptTiles: shellKeptTiles(ask),
    keepScreenOn: (isOn) => tellShell('sunshineScreenOn', String(isOn)),
    locator: shellLocator(),
    isReadAloud: followShellReader(),
    timeZone: followShellTimeZone(),
    pickers: shellPickers,
    isOnline: followShellNetwork(),
    isSlowed: signal(false),
  };
}
