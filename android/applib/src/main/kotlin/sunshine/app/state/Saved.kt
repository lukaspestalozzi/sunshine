package sunshine.app.state

import android.os.Bundle
import sunshine.app.engine.OverlayEngine
import sunshine.core.Camera
import sunshine.core.LatLon
import sunshine.core.ViewArea

/**
 * What VIEW-4 restores after the platform ended the app (design D3's second rule): the screen, an
 * open dialog, the area of an open page, the camera, the selected time and the overlay choice, in
 * the saved instance state. `MainActivity` makes it from the graph's services when it saves and
 * when it restores; the open page's scroll position is saved beside it by the shell, through
 * Compose's `rememberSaveable` in the same saved state (`App`). Nothing else is restored: the
 * search field starts empty, unsaved custom values are lost, the location button is idle, and the
 * overlay is computed again (VIEW-4).
 *
 * The camera, the time and the overlay choice are put back through the services' own doors
 * ([CameraState.moveTo], [Selection.select], [OverlayEngine.setEnabled]), before the first frame,
 * so that the return draws no frame with the launch's view.
 */
class Saved(
    private val router: Router,
    private val camera: CameraState,
    private val selection: Selection,
    private val overlay: OverlayEngine
) {
    /** What the saved instance state holds of the app. */
    fun save(): Bundle = encode(state())

    /** Restores what [save] wrote, at a return that is no launch (VIEW-4); a bundle it cannot read changes nothing. */
    fun restore(saved: Bundle) {
        decode(saved)?.let { apply(it) }
    }

    /** The app's state that VIEW-4 restores, read from the services now. */
    fun state(): SavedState = SavedState(
        page = router.page.value,
        dialog = router.dialog.value,
        area = router.area.value,
        camera = camera.camera.value,
        instantMs = selection.instant.value,
        overlayOn = overlay.enabled.value
    )

    /** Puts [state] back into the services. */
    fun apply(state: SavedState) {
        camera.moveTo(state.camera)
        selection.select(state.instantMs)
        overlay.setEnabled(state.overlayOn)
        router.restore(state.page, state.dialog, state.area)
    }

    companion object {
        /** The key of the app's state in the activity's saved state registry. */
        const val KEY = "sunshine.saved"

        private const val VERSION = 1
        private const val K_VERSION = "version"
        private const val K_PAGE = "page"
        private const val K_DIALOG = "dialog"
        private const val K_AREA = "area"
        private const val K_CAMERA = "camera"
        private const val K_INSTANT = "instant"
        private const val K_OVERLAY = "overlay"

        /** [state] as a bundle of plain values, so that it survives the platform's parcel. */
        fun encode(state: SavedState): Bundle = Bundle().apply {
            putInt(K_VERSION, VERSION)
            putString(K_PAGE, state.page.name)
            state.dialog?.let { putString(K_DIALOG, dialogText(it)) }
            state.area?.let { putDoubleArray(K_AREA, doubleArrayOf(it.center.lat, it.center.lon, it.zoom, it.widthPt, it.heightPt)) }
            putDoubleArray(K_CAMERA, doubleArrayOf(state.camera.center.lat, state.camera.center.lon, state.camera.zoom))
            putLong(K_INSTANT, state.instantMs)
            putBoolean(K_OVERLAY, state.overlayOn)
        }

        /** What [encode] wrote, or null when [bundle] is not such a state. */
        fun decode(bundle: Bundle): SavedState? {
            if (bundle.getInt(K_VERSION, 0) != VERSION) return null
            val page = Page.entries.firstOrNull { it.name == bundle.getString(K_PAGE) } ?: return null
            val dialog = bundle.getString(K_DIALOG)?.let { dialogOf(it) ?: return null }
            val area = bundle.getDoubleArray(K_AREA)?.let {
                if (it.size != 5) return null
                ViewArea(LatLon(it[0], it[1]), it[2], it[3], it[4])
            }
            val c = bundle.getDoubleArray(K_CAMERA)?.takeIf { it.size == 3 } ?: return null
            if (!bundle.containsKey(K_INSTANT) || !bundle.containsKey(K_OVERLAY)) return null
            return SavedState(
                page = page,
                dialog = dialog,
                area = area,
                camera = Camera(LatLon(c[0], c[1]), c[2]),
                instantMs = bundle.getLong(K_INSTANT),
                overlayOn = bundle.getBoolean(K_OVERLAY)
            )
        }

        private fun dialogText(dialog: Dialog): String = when (dialog) {
            Dialog.Date -> "date"
            Dialog.Time -> "time"
            Dialog.Licences -> "licences"
            is Dialog.ChoiceOf -> "choice:${dialog.choice.name}"
            is Dialog.DeleteRegion -> "delete:${dialog.regionId}"
        }

        private fun dialogOf(text: String): Dialog? = when {
            text == "date" -> Dialog.Date

            text == "time" -> Dialog.Time

            text == "licences" -> Dialog.Licences

            text.startsWith("choice:") -> Choice.entries.firstOrNull {
                it.name == text.removePrefix("choice:")
            }?.let { Dialog.ChoiceOf(it) }

            text.startsWith("delete:") -> text.removePrefix("delete:").toLongOrNull()?.let { Dialog.DeleteRegion(it) }

            else -> null
        }
    }
}

/** The app's state that VIEW-4 restores (see [Saved]). */
data class SavedState(
    val page: Page,
    val dialog: Dialog?,
    val area: ViewArea?,
    val camera: Camera,
    val instantMs: Long,
    val overlayOn: Boolean
)
