/**
 * The stored form of the settings (architecture section 8): one JSON document
 * `{ "v": 1, "values": { <setting>: <value>, … } }` under one key. Reading never fails (SET-19):
 * a document that cannot be read as a whole gives every default; a value that cannot be read, or
 * is not allowed, gives that setting's default; a missing value gives its default (SET-18).
 */
import type { Settings, SettingName } from './schema';
import { DEFAULT_SETTINGS, SETTING_NAMES, VALID } from './schema';

/** The storage key of the settings document. */
export const SETTINGS_KEY = 'sunshine.settings';
export const SETTINGS_DOCUMENT_VERSION = 1;

/** The raw values of a stored document, or null when it cannot be read as a whole. */
export function readDocumentValues(text: string | null): Record<string, unknown> | null {
  if (text === null) return {};
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return null;
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return null;
  const doc = parsed as Record<string, unknown>;
  if (doc.v !== SETTINGS_DOCUMENT_VERSION) return null;
  const values = doc.values;
  if (typeof values !== 'object' || values === null || Array.isArray(values)) return null;
  return values as Record<string, unknown>;
}

/** The settings of a stored document (null: nothing stored). */
export function decodeSettings(text: string | null): Settings {
  const values = readDocumentValues(text);
  if (values === null) return DEFAULT_SETTINGS;
  const settings: Record<string, unknown> = {};
  for (const name of SETTING_NAMES) {
    const value = values[name];
    settings[name] = value !== undefined && VALID[name](value) ? value : DEFAULT_SETTINGS[name];
  }
  return Object.freeze(settings) as unknown as Settings;
}

/** The stored document of the given values; raw values are written as they are (seeds, tests). */
export function encodeDocument(values: Partial<Record<SettingName, unknown>> | Record<string, unknown>): string {
  return JSON.stringify({ v: SETTINGS_DOCUMENT_VERSION, values });
}

export function encodeSettings(settings: Settings): string {
  return encodeDocument(settings);
}
