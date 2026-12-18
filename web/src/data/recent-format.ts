// The recent entries of the search (FIND-8; change web-0-13): what they are, how one is recorded, and how
// the list is stored. Pure; the place store (`places.ts`) keeps them in the site's storage.
//
// - A recent entry is a place that was chosen (with what its entry showed, so that it shows the same
//   later, also when the saved place has gone), or a text with which the search page was left.
// - Recording an entry that is already there, the same map object (the place's id) or the same text
//   ignoring case, moves the one recorded first to the top, as it was first recorded. Only the 5 most
//   recent are kept.
// - Stored as one localStorage entry, `sunshine.recent`: JSON, the most recent first. An entry that cannot
//   be read is left out; a text that cannot be read at all gives no entries (STATE-4).

import type { Place } from '../core/search.ts';

export type RecentEntry =
  { readonly kind: 'place'; readonly place: Place } | { readonly kind: 'text'; readonly text: string };

/** FIND-8: the most recent entries kept. */
export const MAX_RECENT = 5;

/** The localStorage entry of the recent entries. */
export const RECENT_KEY = 'sunshine.recent';

/** FIND-8: a text as it is recorded: trimmed, with its white space collapsed. */
export function recordedText(text: string): string {
  return text.trim().replace(/\s+/gu, ' ');
}

/** Whether two entries are one (FIND-8): the same map object, or the same text ignoring case. */
export function sameEntry(a: RecentEntry, b: RecentEntry): boolean {
  if (a.kind === 'place' && b.kind === 'place') return a.place.id === b.place.id;
  if (a.kind === 'text' && b.kind === 'text') return a.text.toLowerCase() === b.text.toLowerCase();
  return false;
}

/** The list after `entry` was recorded: it, or the one recorded first that is the same, at the top. */
export function withRecorded(list: readonly RecentEntry[], entry: RecentEntry): RecentEntry[] {
  const earlier = list.find((e) => sameEntry(e, entry));
  const top = earlier ?? entry;
  return [top, ...list.filter((e) => e !== earlier)].slice(0, MAX_RECENT);
}

/** The stored text of a list. */
export function recentText(list: readonly RecentEntry[]): string {
  return JSON.stringify(
    list.map((e) =>
      e.kind === 'text'
        ? { kind: 'text', text: e.text }
        : {
            kind: 'place',
            place: {
              id: e.place.id,
              title: e.place.title,
              line: e.place.line,
              position: { lat: e.place.position.lat, lon: e.place.position.lon },
              extent: e.place.extent,
            },
          },
    ),
  );
}

/** The list of a stored text; entries that cannot be read are left out. */
export function parseRecent(text: string | null): RecentEntry[] {
  if (text === null) return [];
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return [];
  }
  if (!Array.isArray(value)) return [];
  const out: RecentEntry[] = [];
  for (const item of value) {
    const entry = entryOf(item);
    if (entry !== null && !out.some((e) => sameEntry(e, entry))) out.push(entry);
  }
  return out.slice(0, MAX_RECENT);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function entryOf(item: unknown): RecentEntry | null {
  if (!isRecord(item)) return null;
  if (item.kind === 'text') {
    return typeof item.text === 'string' && recordedText(item.text) !== ''
      ? { kind: 'text', text: recordedText(item.text) }
      : null;
  }
  if (item.kind !== 'place' || !isRecord(item.place)) return null;
  const p = item.place;
  const position = p.position;
  if (typeof p.id !== 'string' || typeof p.title !== 'string' || typeof p.line !== 'string') return null;
  if (!isRecord(position) || !Number.isFinite(position.lat) || !Number.isFinite(position.lon)) return null;
  const extent = p.extent;
  const goodExtent =
    extent === null ||
    extent === undefined ||
    (Array.isArray(extent) && extent.length === 4 && extent.every((v) => Number.isFinite(v)));
  if (!goodExtent) return null;
  return {
    kind: 'place',
    place: {
      id: p.id,
      title: p.title,
      line: p.line,
      position: { lat: position.lat as number, lon: position.lon as number },
      extent: Array.isArray(extent) ? (extent as unknown as [number, number, number, number]) : null,
    },
  };
}
