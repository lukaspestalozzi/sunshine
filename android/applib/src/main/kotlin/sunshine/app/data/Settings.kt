package sunshine.app.data

import androidx.compose.runtime.State
import androidx.compose.runtime.mutableStateOf
import sunshine.app.platform.Platform

/**
 * The settings and what else persists (CFG-1, STATE-3, STATE-4, design D4.6), read from the
 * preferences file [SettingsFormat.PREFERENCES] once, synchronously, when the graph is built, so
 * that they are there before the first frame. Each value falls back to its default on its own; a
 * file that cannot be read gives all defaults.
 *
 * Package 04 writes the reading; package 22 writes [update]'s storing (one `apply()` of the
 * changed entries per change, [SettingsFormat.changedEntries]) and what a launch resets.
 */
class Settings(private val platform: Platform) : AppService {
    private val current = mutableStateOf(read())

    /** The current values; changed on the main thread only. */
    val values: State<StoredSettings> = current

    /** Changes the settings: the new values take effect at once (CFG-1) and are stored. */
    fun update(change: (StoredSettings) -> StoredSettings) {
        current.value = change(current.value)
    }

    private fun read(): StoredSettings = try {
        SettingsFormat.fromEntries(platform.storage.preferences(SettingsFormat.PREFERENCES).all)
    } catch (_: RuntimeException) {
        // STATE-4: storage that cannot be read gives every default, and the app starts.
        StoredSettings()
    }
}
