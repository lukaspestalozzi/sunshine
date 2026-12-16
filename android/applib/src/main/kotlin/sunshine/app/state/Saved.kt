package sunshine.app.state

import android.os.Bundle
import sunshine.app.engine.OverlayEngine

/**
 * What VIEW-4 restores after the platform ended the app (design D3's second rule): the screen, the
 * open page's scroll position, an open dialog, the camera, the selected time and the overlay choice,
 * in the saved instance state. `MainActivity` makes it from the graph's services when it saves and
 * when it restores. Package 18 writes the body.
 */
class Saved(
    private val router: Router,
    private val camera: CameraState,
    private val selection: Selection,
    private val overlay: OverlayEngine
) {
    /** What the saved instance state holds of the app. */
    fun save(): Bundle = Bundle()

    /** Restores what [save] wrote, at a return that is no launch (VIEW-4). */
    fun restore(saved: Bundle) {}
}
