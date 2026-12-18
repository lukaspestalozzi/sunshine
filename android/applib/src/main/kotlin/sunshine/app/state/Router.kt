package sunshine.app.state

import androidx.compose.runtime.State
import androidx.compose.runtime.mutableStateOf
import sunshine.app.data.AppService
import sunshine.app.data.SettingsFormat
import sunshine.core.ViewArea

/** The screens of VIEW-1: the map screen and the full-window pages. */
enum class Page(
    /** The page that back leads to (VIEW-2); null on the map. */
    val parent: Page?
) {
    MAP(null),
    SETTINGS(MAP),
    SEARCH(MAP),
    CUSTOM_RESOLUTION(SETTINGS),
    OFFLINE_MAPS(SETTINGS)
}

/** The settings that a single-choice dialog sets (CFG-1), with their labels. */
enum class Choice(val label: String) {
    COORDINATES(SettingsFormat.LABEL_COORDINATES),
    START_AT(SettingsFormat.LABEL_START_AT),
    SHADE_RESOLUTION(SettingsFormat.LABEL_SHADE_RESOLUTION),
    BROWSED_TILES_LIMIT(SettingsFormat.LABEL_BROWSED_LIMIT),
    REUSE_SEARCHES(SettingsFormat.LABEL_REUSE_SEARCHES)
}

/** The dialogs of VIEW-1. */
sealed interface Dialog {
    /** The date picker (INFO-4). */
    data object Date : Dialog

    /** The clock picker (INFO-4). */
    data object Time : Dialog

    /** A setting's single-choice dialog (CFG-1). */
    data class ChoiceOf(val choice: Choice) : Dialog

    /** The confirmation of a region's deletion (REG-6). */
    data class DeleteRegion(val regionId: Long) : Dialog

    /** The open-source licence notices (CFG-3; the website's decision 9). */
    data object Licences : Dialog
}

/**
 * Which screen and dialog are shown (VIEW-1 to VIEW-3, design D4.8): [open] goes to a page, [back]
 * closes the dialog, else goes up one level, and answers false on the map, where `MainActivity`
 * then closes the map screen (ANDROID-3). [area] is the map view when the first page was opened
 * from the map: `Search` works on it, `Offline maps` on that of `Settings` (VIEW-3). Package 04
 * wrote the navigation; package 18 added [restore] for the saved state (VIEW-4, `Saved`); the
 * shell routes the platform's back and the pages' arrows to [back].
 */
class Router(private val camera: CameraState) : AppService {
    private val currentPage = mutableStateOf(Page.MAP)
    private val currentDialog = mutableStateOf<Dialog?>(null)
    private val currentArea = mutableStateOf<ViewArea?>(null)

    val page: State<Page> = currentPage
    val dialog: State<Dialog?> = currentDialog

    /** The map view when a page was opened from the map; null on the map. */
    val area: State<ViewArea?> = currentArea

    /** Goes to a page; from the map it notes the map view first (VIEW-3). */
    fun open(page: Page) {
        if (page == currentPage.value) return
        if (currentPage.value == Page.MAP) currentArea.value = camera.area.value
        currentDialog.value = null
        currentPage.value = page
        if (page == Page.MAP) currentArea.value = null
    }

    /** Shows a dialog over the current screen. */
    fun openDialog(dialog: Dialog) {
        currentDialog.value = dialog
    }

    /** Closes the dialog that is shown, if any. */
    fun closeDialog() {
        currentDialog.value = null
    }

    /**
     * Puts back what the saved instance state held at a return that is no launch (VIEW-4): the
     * screen, its dialog and the map view on which its pages work. The page's own parents are not
     * visited: back from it goes up as from a page opened by hand.
     */
    fun restore(page: Page, dialog: Dialog?, area: ViewArea?) {
        currentPage.value = page
        currentDialog.value = dialog
        currentArea.value = if (page == Page.MAP) null else area
    }

    /** Back (VIEW-2): closes the dialog, else goes up one level; false on the map, where nothing changed. */
    fun back(): Boolean {
        if (currentDialog.value != null) {
            currentDialog.value = null
            return true
        }
        val parent = currentPage.value.parent ?: return false
        open(parent)
        return true
    }
}
