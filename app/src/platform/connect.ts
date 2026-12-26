import { signal } from '@preact/signals';
import type { Port, Start } from './port';
import { fetchTile, followShellNetwork, followShellWindow, messageTiles } from './shell';
import { website } from './website';

/** The port of the platform that the page runs on. */
export function connect(): Port {
  if (!window.sunshineWindow) return website();
  followShellWindow();
  const get = window.sunshineTiles ? messageTiles(window.sunshineTiles) : fetchTile;
  const state = window.sunshineState ?? window.webkit?.messageHandlers.sunshineState;
  if (!state) throw new Error('The shell keeps no state');
  return {
    tile: (source, z, x, y, signal) => get(`${source}/${z}/${x}/${y}`, signal),
    start: window.sunshineStart as Start,
    keep: (text) => state.postMessage(text),
    isOnline: followShellNetwork(),
    isSlowed: signal(false),
  };
}
