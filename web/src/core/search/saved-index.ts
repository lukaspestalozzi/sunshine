/**
 * The saved places and saved answers in memory (SRCH-19 to SRCH-21): each place once by its key,
 * with its title's words folded once when it is added, so that the saved matches of a text are a
 * scan without allocation per place (PERF-14, C.5).
 */
import type { LatLon } from '../geo';
import type { Entry } from './entries';
import { answerEntries, savedMatchEntries, titleOf } from './entries';
import type { Place } from './photon';
import { foldedWords, wordsMatch } from './text';

export interface SavedPlaceRecord extends Place {
  /** When the answer that holds it arrived, epoch ms of S. */
  readonly receivedAt: number;
}

export interface SavedAnswerRecord {
  /** The normalized text (SRCH-8). */
  readonly text: string;
  /** The rounded crosshair (SRCH-8). */
  readonly lat: number;
  readonly lon: number;
  readonly receivedAt: number;
  /** The keys of its places, in Photon's order. */
  readonly places: readonly string[];
}

interface Indexed {
  readonly place: SavedPlaceRecord;
  readonly words: readonly string[];
}

/** The key of an answer: its normalized text and rounded crosshair. */
export function answerKey(text: string, lat: number, lon: number): string {
  return `${text}|${lat.toFixed(1)}|${lon.toFixed(1)}`;
}

export class SavedIndex {
  private readonly places = new Map<string, Indexed>();
  private readonly answers = new Map<string, SavedAnswerRecord>();

  get placeCount(): number {
    return this.places.size;
  }

  /** Adds places and answers; a place or an answer of the same key replaces the one held (SRCH-20). */
  add(places: Iterable<SavedPlaceRecord>, answers: Iterable<SavedAnswerRecord>): void {
    for (const place of places) this.places.set(place.key, { place, words: foldedWords(titleOf(place)) });
    for (const answer of answers) this.answers.set(answerKey(answer.text, answer.lat, answer.lon), answer);
  }

  clear(): void {
    this.places.clear();
    this.answers.clear();
  }

  /** SRCH-19: the saved places of any age whose title matches the text, as entries. */
  matches(text: string, crosshair: LatLon): Entry[] {
    const words = foldedWords(text);
    if (words.length === 0) return [];
    const found: SavedPlaceRecord[] = [];
    for (const { place, words: titleWords } of this.places.values()) {
      if (wordsMatch(words, titleWords)) found.push(place);
    }
    return savedMatchEntries(found, crosshair);
  }

  /**
   * SRCH-21: the entries of the saved answer for the normalized text at the rounded crosshair when
   * it arrived less than `reuseMs` before `now`; null when there is none so young.
   */
  reusable(text: string, rounded: LatLon, now: number, reuseMs: number, crosshair: LatLon): Entry[] | null {
    const answer = this.answers.get(answerKey(text, rounded.lat, rounded.lon));
    if (answer === undefined || !(now - answer.receivedAt < reuseMs)) return null;
    const places: Place[] = [];
    for (const key of answer.places) {
      const held = this.places.get(key);
      if (held !== undefined) places.push(held.place);
    }
    return answerEntries(places, crosshair);
  }
}
