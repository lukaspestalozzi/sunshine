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

/** The settings as the app reads them from its preferences file when the graph is built (STATE-4). */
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
        SettingsFormat.write(file.edit(), SettingsFormat.toEntries(rows)).commit()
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
        SettingsFormat.write(file.edit(), SettingsFormat.toEntries(rows)).commit()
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
}
