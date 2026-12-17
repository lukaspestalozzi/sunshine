package sunshine.app.data

import android.content.Context
import android.content.SharedPreferences
import androidx.test.core.app.ApplicationProvider
import org.junit.Assert.assertEquals
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import sunshine.app.platform.Platform
import sunshine.app.platform.RealPlatform
import sunshine.app.platform.Storage
import sunshine.core.Camera
import sunshine.core.CoordFormat
import sunshine.core.LatLon

/** The settings as the app reads them from its preferences files when the graph is built (STATE-4). */
@RunWith(RobolectricTestRunner::class)
class SettingsTest {
    private val context: Context = ApplicationProvider.getApplicationContext()
    private val platform = RealPlatform(context)
    private val file: SharedPreferences = platform.storage.preferences(SettingsFormat.PREFERENCES)

    @Test
    fun aFreshInstallHasTheDefaults() {
        assertEquals(StoredSettings(), Settings(platform).values.value)
    }

    @Test
    fun theStoredValuesAreReadAsStep33WritesThem() {
        val rows =
            mapOf(
                "Coordinates" to "Swiss grid LV95",
                "Shade resolution" to "Custom",
                "Sun & shade cell" to "8 pt",
                "Sun & shade step" to "30 min",
                "Last view" to "46.6863° N, 7.8632° E at map zoom 12",
                "First-run hint" to "dismissed"
            )
        writeByFile(SettingsFormat.toEntries(rows))
        val expected =
            StoredSettings(
                coordinates = CoordFormat.LV95,
                shadeResolution = ShadeResolution.CUSTOM,
                customResolution = Resolution(8, 30),
                lastView = Camera(LatLon(46.6863, 7.8632), 12.0),
                hintDismissed = true
            )
        assertEquals(expected, Settings(platform).values.value)
    }

    @Test
    fun unreadableValuesInTheFileFallBackAlone() {
        val rows =
            mapOf(
                "Last view" to "unreadable",
                "Overlay opacity" to "unreadable",
                "Sun & shade cell" to "unreadable",
                "Coordinates" to "Furlongs",
                "Keep screen on" to "on"
            )
        writeByFile(SettingsFormat.toEntries(rows))
        assertEquals(StoredSettings(keepScreenOn = true), Settings(platform).values.value)
    }

    @Test
    fun aWriteOfNullRemovesTheKey() {
        SettingsFormat.write(file.edit(), mapOf(SettingsFormat.KEEP_SCREEN_ON to true)).commit()
        SettingsFormat.write(file.edit(), mapOf(SettingsFormat.KEEP_SCREEN_ON to null)).commit()
        assertEquals(false, file.contains(SettingsFormat.KEEP_SCREEN_ON))
    }

    @Test
    fun storageThatCannotBeReadGivesEveryDefault() {
        val broken =
            object : Platform by platform {
                override val storage: Storage =
                    object : Storage by platform.storage {
                        override fun preferences(name: String): SharedPreferences = throw IllegalStateException("the disk is gone")
                    }
            }
        SettingsFormat.write(file.edit(), mapOf(SettingsFormat.KEEP_SCREEN_ON to true)).commit()
        assertEquals(StoredSettings(), Settings(broken).values.value)
    }

    @Test
    fun aChangeTakesEffectAtOnce() {
        val settings = Settings(platform)
        settings.update { it.copy(overlayOpacityPercent = 80) }
        assertEquals(80, settings.values.value.overlayOpacityPercent)
    }

    @Test
    fun aChangeIsStoredAndTheNextStartReadsIt() {
        val settings = Settings(platform)
        val changed =
            StoredSettings(
                coordinates = CoordFormat.LV95,
                keepScreenOn = true,
                startAt = StartAt.ALPS_OVERVIEW,
                overlayOpacityPercent = 30,
                shadeResolution = ShadeResolution.CUSTOM,
                customResolution = Resolution(7, 20),
                browsedLimitMiB = 2048,
                reuseSearches = ReuseSearches.DAYS_365,
                debug = DebugSwitches(timings = true, agreement = true)
            )
        settings.update { changed }
        assertEquals(changed, settings.values.value)
        assertEquals("STATE-4: what the next start reads", changed, Settings(platform).values.value)
    }

    @Test
    fun onlyTheEntriesThatAChangeAltersAreWritten() {
        val settings = Settings(platform)
        // Written behind the settings' back: a write of every entry would put the default back.
        SettingsFormat.write(file.edit(), mapOf(SettingsFormat.KEEP_SCREEN_ON to true)).commit()
        settings.update { it.copy(overlayOpacityPercent = 40) }
        assertEquals(true, file.getBoolean(SettingsFormat.KEEP_SCREEN_ON, false))
        assertEquals(StoredSettings(keepScreenOn = true, overlayOpacityPercent = 40), Settings(platform).values.value)
    }

    @Test
    fun aChangeThatAltersNothingWritesNothing() {
        val settings = Settings(platform)
        var edits = 0
        val counting =
            object : Platform by platform {
                override val storage: Storage =
                    object : Storage by platform.storage {
                        override fun preferences(name: String): SharedPreferences = CountingPreferences(file) { edits++ }
                    }
            }
        val watched = Settings(counting)
        watched.update { it }
        watched.update { it.copy(overlayOpacityPercent = it.overlayOpacityPercent) }
        assertEquals(0, edits)
        watched.update { it.copy(keepScreenOn = true) }
        assertEquals(1, edits)
        assertEquals(false, settings.values.value.keepScreenOn)
    }

    @Test
    fun aStoreThatRefusesTheWriteKeepsTheChangeForThisRun() {
        val refusing =
            object : Platform by platform {
                override val storage: Storage =
                    object : Storage by platform.storage {
                        override fun preferences(name: String): SharedPreferences =
                            CountingPreferences(file) { throw IllegalStateException("read-only") }
                    }
            }
        val settings = Settings(refusing)
        settings.update { it.copy(startAt = StartAt.MY_LOCATION) }
        assertEquals(StartAt.MY_LOCATION, settings.values.value.startAt)
        assertEquals(StartAt.LAST_VIEW, Settings(platform).values.value.startAt)
    }

    @Test
    fun theLastViewTheDetailsAndTheHintAreStoredApartFromTheSettings() {
        Settings(platform).update {
            it.copy(keepScreenOn = true, lastView = Camera(LatLon(46.6863, 7.8632), 12.0), detailsExpanded = true, hintDismissed = true)
        }
        val local = platform.storage.preferences(SettingsFormat.LOCAL_PREFERENCES)
        assertEquals(setOf(SettingsFormat.KEEP_SCREEN_ON), file.all.keys)
        assertEquals(setOf(SettingsFormat.LAST_VIEW, SettingsFormat.DETAILS_EXPANDED, SettingsFormat.HINT_DISMISSED), local.all.keys)
        assertEquals("46.6863,7.8632,12.0", local.getString(SettingsFormat.LAST_VIEW, null))
    }

    @Test
    fun aValueInTheOtherFileIsNotRead() {
        // No migration: a last view that an earlier version stored with the settings is not read.
        SettingsFormat.write(
            file.edit(),
            mapOf(SettingsFormat.LAST_VIEW to "46.6863,7.8632,12.0", SettingsFormat.HINT_DISMISSED to true)
        ).commit()
        val local = platform.storage.preferences(SettingsFormat.LOCAL_PREFERENCES)
        SettingsFormat.write(local.edit(), mapOf(SettingsFormat.KEEP_SCREEN_ON to true)).commit()
        assertEquals(StoredSettings(), Settings(platform).values.value)
    }

    @Test
    fun aFileThatCannotBeReadGivesTheDefaultsOfItsValuesAlone() {
        writeByFile(SettingsFormat.toEntries(StoredSettings(keepScreenOn = true, hintDismissed = true)))
        val localBroken =
            object : Platform by platform {
                override val storage: Storage =
                    object : Storage by platform.storage {
                        override fun preferences(name: String): SharedPreferences = if (name ==
                            SettingsFormat.LOCAL_PREFERENCES
                        ) {
                            throw IllegalStateException("unreadable")
                        } else {
                            platform.storage.preferences(name)
                        }
                    }
            }
        assertEquals(StoredSettings(keepScreenOn = true), Settings(localBroken).values.value)
    }

    /** Writes [entries] as the app stores them: each into the preferences file that holds its key. */
    private fun writeByFile(entries: Map<String, Any?>) {
        for ((name, part) in SettingsFormat.byFile(entries)) SettingsFormat.write(platform.storage.preferences(name).edit(), part).commit()
    }

    /** The preferences [file], calling [onEdit] at each `edit()`. */
    private class CountingPreferences(private val file: SharedPreferences, private val onEdit: () -> Unit) : SharedPreferences by file {
        override fun edit(): SharedPreferences.Editor {
            onEdit()
            return file.edit()
        }
    }
}
