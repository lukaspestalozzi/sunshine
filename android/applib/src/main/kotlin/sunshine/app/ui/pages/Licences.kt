package sunshine.app.ui.pages

import android.content.res.AssetManager
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import org.json.JSONArray
import org.json.JSONObject
import sunshine.app.AppGraph
import sunshine.app.ui.look.Palette
import sunshine.app.ui.look.TextAction
import sunshine.app.ui.look.TypeScale

/**
 * The open-source licence notices (CFG-3, design D8 14), as a dialog (the website's decision 9):
 * every library in the APK from `assets/licences.json` (which the build holds equal to the
 * libraries, `run.mjs licences`), the bundled typefaces and icons from
 * `assets/notices/fonts-and-icons.json`, the data sources of SRC-2, and the text of each licence.
 * The files are read off the main thread when the dialog opens; until then the dialog says so,
 * and a failure says that the notices could not be loaded. `Close`, back and a tap outside close it.
 */
@Composable
fun LicencesDialog(graph: AppGraph, modifier: Modifier = Modifier) {
    val assets = LocalContext.current.applicationContext.assets
    val load = remember { mutableStateOf<NoticesLoad>(NoticesLoad.Loading) }
    DisposableEffect(Unit) {
        val task = graph.platform.tasks.io("licence-notices", { readNotices(assets) }) { result ->
            load.value = result.fold({ NoticesLoad.Loaded(it) }, { NoticesLoad.Failed })
        }
        onDispose { task.cancel() }
    }
    val close = { graph.router.closeDialog() }
    AlertDialog(
        onDismissRequest = close,
        confirmButton = { TextAction(LicenceTexts.CLOSE, close) },
        title = { Text(LicenceTexts.TITLE, Modifier.semantics { heading() }, style = TypeScale.titleLarge) },
        text = { NoticesList(load.value) },
        containerColor = Palette.Paper,
        titleContentColor = Palette.Ink,
        textContentColor = Palette.Ink,
        modifier = modifier
    )
}

/** The texts of the licences dialog. */
object LicenceTexts {
    const val TITLE = "Open-source licences"
    const val CLOSE = "Close"
    const val LOADING = "Loading the notices…"
    const val FAILED = "The licence notices could not be loaded."
    const val INTRO =
        "Sunshine is licensed under the Apache License 2.0. It bundles these libraries, typefaces and icons, " +
            "and shows data from these sources."
    const val LIBRARIES = "Libraries"
    const val TYPEFACES = "Typefaces and icons"
    const val DATA = "Data"
    const val TEXTS = "Licence texts"
    const val APACHE = "Apache License 2.0"
}

/** The notices as the dialog shows them. */
data class Notices(val libraries: List<LibraryNotice>, val typefaces: List<TypefaceNotice>, val texts: List<LicenceText>)

/** One library of the APK: its name, its Maven coordinates with the version, and its licences' names. */
data class LibraryNotice(val name: String, val coordinates: String, val licences: List<String>)

/** One bundled typeface or icon set: its name, what it is used for, its copyright and its licence. */
data class TypefaceNotice(val name: String, val use: String, val copyright: String, val licence: String)

/** The full text of a licence, under its [title]. */
data class LicenceText(val title: String, val text: String)

/** The state of the dialog's notices. */
sealed interface NoticesLoad {
    data object Loading : NoticesLoad

    data class Loaded(val notices: Notices) : NoticesLoad

    data object Failed : NoticesLoad
}

private const val LIBRARIES_FILE = "licences.json"
private const val NOTICES_FOLDER = "notices"
private const val FONTS_AND_ICONS_FILE = "fonts-and-icons.json"
private const val APACHE_FILE = "Apache-2.0-MaterialSymbols.txt"

/** Reads the notices from the APK's assets; an exception when a file is missing or not as written. */
fun readNotices(assets: AssetManager): Notices {
    fun read(path: String): String = assets.open(path).use { it.readBytes().toString(Charsets.UTF_8) }
    return notices(read(LIBRARIES_FILE), read("$NOTICES_FOLDER/$FONTS_AND_ICONS_FILE")) { read("$NOTICES_FOLDER/$it") }
}

/**
 * The notices from the texts of `licences.json` ([libraries]) and of `fonts-and-icons.json`
 * ([fontsAndIcons]); [text] reads a licence text of the notices' folder by its file name. The
 * Apache License 2.0 is shown once for every library and the icons that it covers; each typeface's
 * licence file once (it starts with that typeface's copyright). Libraries come sorted by name.
 */
fun notices(libraries: String, fontsAndIcons: String, text: (String) -> String): Notices {
    val libs = parseLibraries(libraries)
    val fonts = JSONObject(fontsAndIcons)
    val typefaces = ArrayList<TypefaceNotice>()
    val files = LinkedHashMap<String, String>()
    val faces = fonts.getJSONArray("typefaces")
    for (i in 0 until faces.length()) {
        val face = faces.getJSONObject(i)
        typefaces += typeface(face)
        val file = face.optString("licenceFile")
        if (file.isNotEmpty()) files[file] = "${face.getString("licence")} (${face.getString("name")})"
    }
    fonts.optJSONObject("icons")?.let { typefaces += typeface(it) }
    val texts = ArrayList<LicenceText>()
    texts += LicenceText(LicenceTexts.APACHE, text(APACHE_FILE))
    for ((file, title) in files) texts += LicenceText(title, text(file))
    return Notices(libs, typefaces, texts)
}

/** The libraries of `licences.json` (Licensee's report), sorted by name, then by coordinates. */
fun parseLibraries(json: String): List<LibraryNotice> {
    val array = JSONArray(json)
    val out = ArrayList<LibraryNotice>(array.length())
    for (i in 0 until array.length()) {
        val lib = array.getJSONObject(i)
        val coordinates = "${lib.getString("groupId")}:${lib.getString("artifactId")}:${lib.getString("version")}"
        val name = lib.optString("name").ifBlank { lib.getString("artifactId") }
        val licences = ArrayList<String>()
        lib.optJSONArray("spdxLicenses")?.let { spdx ->
            for (j in 0 until spdx.length()) licences += spdx.getJSONObject(j).getString("name")
        }
        lib.optJSONArray("unknownLicenses")?.let { unknown ->
            for (j in 0 until unknown.length()) {
                val licence = unknown.getJSONObject(j)
                licences += listOf(licence.optString("name"), licence.optString("url")).filter { it.isNotBlank() }.joinToString(", ")
            }
        }
        out += LibraryNotice(name, coordinates, licences)
    }
    return out.sortedWith(compareBy({ it.name.lowercase() }, { it.coordinates }))
}

private fun typeface(o: JSONObject): TypefaceNotice =
    TypefaceNotice(o.getString("name"), o.optString("use"), o.optString("copyright"), o.getString("licence"))

/** The dialog's content: a list that scrolls, read in order (LOOK-5). */
@Composable
private fun NoticesList(load: NoticesLoad) {
    when (load) {
        NoticesLoad.Loading -> Text(LicenceTexts.LOADING, style = TypeScale.bodyMedium)

        NoticesLoad.Failed -> Text(LicenceTexts.FAILED, style = TypeScale.bodyMedium)

        is NoticesLoad.Loaded -> {
            val notices = load.notices
            LazyColumn(Modifier.fillMaxWidth()) {
                item { Text(LicenceTexts.INTRO, Modifier.padding(bottom = 8.dp), style = TypeScale.bodyMedium) }
                item { NoticeHeading(LicenceTexts.LIBRARIES) }
                items(notices.libraries, key = { it.coordinates }) { lib ->
                    NoticeEntry(lib.name, lib.coordinates, lib.licences.joinToString("; "))
                }
                item { NoticeHeading(LicenceTexts.TYPEFACES) }
                items(notices.typefaces, key = { it.name }) { face ->
                    NoticeEntry(face.name, face.copyright, face.licence)
                }
                item { NoticeHeading(LicenceTexts.DATA) }
                items(DATA_SOURCES) { source -> NoticeEntry(source, null, null) }
                item { NoticeHeading(LicenceTexts.TEXTS) }
                items(notices.texts, key = { it.title }) { text ->
                    Column(Modifier.fillMaxWidth().padding(vertical = 4.dp)) {
                        Text(text.title, Modifier.semantics { heading() }, style = TypeScale.bodyLarge)
                        Text(text.text.trim(), style = TypeScale.bodySmall)
                    }
                }
            }
        }
    }
}

/** The attributions of SRC-2, as About shows them. */
private val DATA_SOURCES = listOf(AboutTexts.MAP, AboutTexts.ELEVATION, AboutTexts.SEARCH)

@Composable
private fun NoticeHeading(text: String) {
    Text(text, Modifier.fillMaxWidth().semantics { heading() }.padding(top = 12.dp, bottom = 4.dp), style = TypeScale.titleMedium)
}

@Composable
private fun NoticeEntry(title: String, detail: String?, licence: String?) {
    Column(Modifier.fillMaxWidth().padding(vertical = 4.dp)) {
        Text(title, style = TypeScale.bodyLarge)
        if (!detail.isNullOrBlank()) Text(detail, style = TypeScale.bodySmall, color = Palette.Slate)
        if (!licence.isNullOrBlank()) Text(licence, style = TypeScale.bodySmall, color = Palette.Slate)
    }
}
