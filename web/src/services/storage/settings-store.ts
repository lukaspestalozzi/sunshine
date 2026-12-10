/**
 * The settings document in the site's storage (SET-17, WEB-10, architecture section 8). Read once,
 * synchronously, before the first map is shown; each change writes the whole document. When the
 * browser refuses the storage, the store keeps working in memory: changes take effect, nothing is
 * kept, and every default applies at the next page load.
 */
import { SETTINGS_KEY, decodeSettings, encodeSettings } from '../../core/settings/codec';
import type { Settings } from '../../core/settings/schema';
import type { KeyValueStore } from '../../ports/storage';

export interface SettingsStore {
  /** The settings read at launch. */
  readonly initial: Settings;
  /** Whether changes are kept; false once the browser refused a read or a write. */
  persistent(): boolean;
  /** Stores the whole document; never throws. */
  save(settings: Settings): void;
}

export function openSettingsStore(kv: KeyValueStore): SettingsStore {
  let persistent = true;
  let initial: Settings;
  try {
    initial = decodeSettings(kv.get(SETTINGS_KEY));
  } catch {
    // SecurityError: site data blocked. Defaults now, and nothing kept (SET-17).
    persistent = false;
    initial = decodeSettings(null);
  }
  return {
    initial,
    persistent: () => persistent,
    save(settings) {
      if (!persistent) return;
      try {
        kv.set(SETTINGS_KEY, encodeSettings(settings));
      } catch {
        persistent = false;
      }
    },
  };
}
