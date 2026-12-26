import type { Port } from './port';
import { fetchTile, followShellWindow, messageTiles } from './shell';
import { website } from './website';

/** The port of the platform that the page runs on. */
export function connect(): Port {
  if (!window.sunshineWindow) return website();
  followShellWindow();
  const get = window.sunshineTiles ? messageTiles(window.sunshineTiles) : fetchTile;
  return { tile: (source, z, x, y, signal) => get(`${source}/${z}/${x}/${y}`, signal) };
}
