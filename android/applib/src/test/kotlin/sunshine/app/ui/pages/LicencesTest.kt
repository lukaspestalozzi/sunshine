package sunshine.app.ui.pages

import android.content.Context
import androidx.test.core.app.ApplicationProvider
import org.json.JSONArray
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

/** The notices of the licences dialog (CFG-3, design D8 14) from the APK's assets. */
@RunWith(RobolectricTestRunner::class)
class LicencesTest {
    private val context: Context = ApplicationProvider.getApplicationContext()

    @Test
    fun aLibraryShowsItsNameCoordinatesAndLicences() {
        val json =
            """
            [
              {"groupId": "org.b", "artifactId": "beta", "version": "2.0", "name": "Beta",
               "spdxLicenses": [{"identifier": "Apache-2.0", "name": "Apache License 2.0", "url": "https://www.apache.org/licenses/LICENSE-2.0"}]},
              {"groupId": "org.a", "artifactId": "alpha", "version": "1.0",
               "unknownLicenses": [{"name": "Alpha Licence", "url": "https://alpha.example/licence"}]}
            ]
            """.trimIndent()
        val libs = parseLibraries(json)
        assertEquals(
            listOf(
                LibraryNotice("alpha", "org.a:alpha:1.0", listOf("Alpha Licence, https://alpha.example/licence")),
                LibraryNotice("Beta", "org.b:beta:2.0", listOf("Apache License 2.0"))
            ),
            libs
        )
    }

    @Test
    fun theLicenceTextsAreTheApacheLicenceOnceAndEachTypefacesOwn() {
        val fonts =
            """
            {"typefaces": [
              {"name": "Face", "use": "Text", "copyright": "Copyright Face", "licence": "SIL Open Font License 1.1", "licenceFile": "OFL-Face.txt"}
            ],
             "icons": {"name": "Icons", "copyright": "Copyright Icons", "licence": "Apache License 2.0", "licenceFile": "Apache-2.0-MaterialSymbols.txt"}}
            """.trimIndent()
        val notices = notices("[]", fonts) { "text of $it" }
        assertEquals(
            listOf(
                TypefaceNotice("Face", "Text", "Copyright Face", "SIL Open Font License 1.1"),
                TypefaceNotice("Icons", "", "Copyright Icons", "Apache License 2.0")
            ),
            notices.typefaces
        )
        assertEquals(
            listOf(
                LicenceText("Apache License 2.0", "text of Apache-2.0-MaterialSymbols.txt"),
                LicenceText("SIL Open Font License 1.1 (Face)", "text of OFL-Face.txt")
            ),
            notices.texts
        )
    }

    @Test
    fun theAssetsHoldEveryLibraryAndEveryLicenceText() {
        val notices = readNotices(context.assets)
        val listed = context.assets.open("licences.json").use { JSONArray(it.readBytes().toString(Charsets.UTF_8)).length() }
        assertEquals(listed, notices.libraries.size)
        assertTrue(notices.libraries.all { it.licences.isNotEmpty() })
        assertEquals(
            listOf("Atkinson Hyperlegible Next", "Atkinson Hyperlegible Mono", "Noto Sans", "Material Symbols Rounded"),
            notices.typefaces.map { it.name }
        )
        assertEquals(4, notices.texts.size)
        assertTrue(notices.texts.first().text.contains("Apache License"))
        assertTrue(notices.texts.drop(1).all { it.text.contains("SIL OPEN FONT LICENSE") })
    }
}
