package sunshine.app.data

import android.content.SharedPreferences
import androidx.compose.runtime.State
import androidx.compose.runtime.mutableStateOf
import sunshine.app.platform.Platform

/**
 * The settings and what else persists (CFG-1, STATE-3, STATE-4, KEEP-1, design D4.6).
 *
 * - **Read once, before the first frame.** The preferences files of [SettingsFormat.FILES] are
 *   read synchronously when the graph is built, so that the first map frame already has the
 *   stored view, the stored settings, the debug switches, the details' state and the hint's
 *   (STATE-4, VIEW-9). Each value falls back to its default on its own; a file that cannot be read
 *   gives the defaults of all its values, and nothing stored keeps the app from starting.
 * - **One write per change.** [update] changes the values in memory at once (CFG-1: every change
 *   takes effect without a restart) and stores the entries that the change altered, and only
 *   those, in one `apply()` of each preferences file that holds one of them. A store that cannot
 *   be written loses the change at the next start, never the app.
 * - **What persists** is the two files, in the app's own storage (KEEP-1): across restarts and
 *   updates of the app (the keys carry no version: an update reads them as they are) and device
 *   restarts, not in the cache that the system or the user clears. The settings' file follows the
 *   platform's backup (PRIVACY-3, `backup_rules.xml`); the file of the last view, the details' state
 *   and the hint's stays on the device (implementation overview, decision A21).
 * - **What a launch resets** (STATE-3) is never stored here: the selected time, the overlay's
 *   choice, the location button's state and the attribution card's live in their services and
 *   start fresh with each launch; a return after the platform ended the app takes the first two
 *   from the saved instance state instead (VIEW-4, `Saved`).
 *
 * Called on the main thread.
 */
class Settings(private val platform: Platform) : AppService {
    private val current = mutableStateOf(read())

    /** The current values; changed on the main thread only. */
    val values: State<StoredSettings> = current

    /**
     * Changes the settings: the new values take effect at once (CFG-1) and the entries that
     * changed are stored, in one write. A change that alters nothing writes nothing.
     */
    fun update(change: (StoredSettings) -> StoredSettings) {
        val before = current.value
        val after = change(before)
        if (after == before) return
        current.value = after
        store(SettingsFormat.changedEntries(before, after))
    }

    /**
     * The preferences file [name], or null where the storage cannot give it (STATE-4). It is asked
     * for at each read and write and never kept: the platform holds it, and a second graph of the
     * same platform shares nothing with this one (`AppGraphTest`).
     */
    private fun open(name: String): SharedPreferences? = try {
        platform.storage.preferences(name)
    } catch (_: RuntimeException) {
        null
    }

    /** Each file's entries of the keys it holds: a key in the other file is not read (no migration). */
    private fun read(): StoredSettings {
        val entries = HashMap<String, Any?>()
        for (name in SettingsFormat.FILES) {
            val stored = try {
                open(name)?.all.orEmpty()
            } catch (_: RuntimeException) {
                // STATE-4: a file that cannot be read gives its defaults, and the app starts.
                emptyMap()
            }
            for ((key, value) in stored) if (SettingsFormat.preferencesOf(key) == name) entries[key] = value
        }
        return SettingsFormat.fromEntries(entries)
    }

    private fun store(entries: Map<String, Any?>) {
        for ((name, part) in SettingsFormat.byFile(entries)) {
            val file = open(name) ?: continue
            try {
                SettingsFormat.write(file.edit(), part).apply()
            } catch (_: RuntimeException) {
                // A store that refuses the write keeps the change for this run only (STATE-4).
            }
        }
    }
}
