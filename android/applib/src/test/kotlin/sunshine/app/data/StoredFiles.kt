package sunshine.app.data

import sunshine.app.platform.Storage

/**
 * Stores [settings] as the app's preferences files hold them, before a graph reads them: each file
 * of [SettingsFormat.FILES] cleared, then every entry written into the file that holds its key.
 */
fun storeSettings(storage: Storage, settings: StoredSettings) {
    val byFile = SettingsFormat.byFile(SettingsFormat.toEntries(settings))
    for (name in SettingsFormat.FILES) {
        val editor = storage.preferences(name).edit().clear()
        check(SettingsFormat.write(editor, byFile[name].orEmpty()).commit()) { "the preferences `$name` were not written" }
    }
}
