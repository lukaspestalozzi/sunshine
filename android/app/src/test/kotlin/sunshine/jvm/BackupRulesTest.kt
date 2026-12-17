package sunshine.jvm

import android.content.Context
import androidx.test.core.app.ApplicationProvider
import com.sunshine.app.R
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.xmlpull.v1.XmlPullParser
import sunshine.app.data.Settings
import sunshine.app.data.SettingsFormat
import sunshine.app.platform.RealPlatform
import sunshine.core.Camera
import sunshine.core.LatLon

/**
 * What the delivered backup rules let a backup or a device transfer take of the stored values
 * (PRIVACY-3; implementation overview, decision A21). The settings follow the platform's backup;
 * the last view, the details' state and the first-run hint's are no settings and stay on the
 * device, as the device's position does (PRIN-5, PRIVACY-2): no file that a section of the rules
 * includes holds them.
 */
@RunWith(RobolectricTestRunner::class)
class BackupRulesTest {
    private val context: Context = ApplicationProvider.getApplicationContext()

    @Test
    fun aBackupAndATransferTakeTheSettingsAndNoValueThatIsNoSetting() {
        val settings = Settings(RealPlatform(context))
        settings.update {
            it.copy(
                keepScreenOn = true,
                lastView = Camera(LatLon(46.6863, 7.8632), 12.0),
                detailsExpanded = true,
                hintDismissed = true
            )
        }
        val sections = sections(R.xml.backup_rules) + sections(R.xml.data_extraction_rules)
        assertEquals(listOf("full-backup-content", "cloud-backup", "device-transfer"), sections.keys.toList())
        for ((section, includes) in sections) {
            val files = includes.map { (domain, path) ->
                assertEquals("$section includes only shared preferences", "sharedpref", domain)
                path
            }
            val keys = files.flatMap { context.getSharedPreferences(it.removeSuffix(".xml"), Context.MODE_PRIVATE).all.keys }.toSet()
            assertTrue("$section takes the settings ($files: $keys)", SettingsFormat.KEEP_SCREEN_ON in keys)
            for (key in listOf(SettingsFormat.LAST_VIEW, SettingsFormat.DETAILS_EXPANDED, SettingsFormat.HINT_DISMISSED)) {
                assertTrue("$section takes no $key ($files: $keys)", key !in keys)
            }
        }
    }

    /** The sections of a rules file, each with what it includes as (domain, path); one with no include holds everything. */
    private fun sections(id: Int): Map<String, List<Pair<String, String>>> {
        val sections = linkedMapOf<String, MutableList<Pair<String, String>>>()
        val parser = context.resources.getXml(id)
        var section: String? = null
        while (parser.next() != XmlPullParser.END_DOCUMENT) {
            if (parser.eventType != XmlPullParser.START_TAG) continue
            when (parser.name) {
                "full-backup-content", "cloud-backup", "device-transfer" -> {
                    section = parser.name
                    sections[parser.name] = mutableListOf()
                }

                "include" -> {
                    val domain = parser.getAttributeValue(null, "domain")
                    val path = parser.getAttributeValue(null, "path")
                    sections.getValue(checkNotNull(section)).add(domain to path)
                }

                "exclude" -> throw AssertionError("the rules exclude ${parser.getAttributeValue(null, "path")}; they only include")
            }
        }
        for ((name, includes) in sections) assertTrue("$name includes something: it would otherwise take every file", includes.isNotEmpty())
        return sections
    }
}
