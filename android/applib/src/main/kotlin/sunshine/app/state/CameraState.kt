package sunshine.app.state

import androidx.compose.runtime.State
import androidx.compose.runtime.mutableStateOf
import sunshine.app.data.AppService
import sunshine.app.data.Settings
import sunshine.app.engine.CameraInput
import sunshine.app.platform.Cancellable
import sunshine.app.platform.Platform
import sunshine.core.Camera
import sunshine.core.ViewArea

/**
 * The map's camera (VIEW-6 to VIEW-9, EARTH-2, EARTH-4, design D4.8): always north-up and flat, at
 * rest 200 ms after its last move by a timer on the app's clock (the website's decision 6), the
 * start view of VIEW-9, the last view stored. Package 21 writes the body; until then the camera
 * stays where it starts.
 */
class CameraState(private val platform: Platform, private val settings: Settings, private val location: LocationState) :
    CameraInput,
    AppService {
    private val currentCamera = mutableStateOf(startCamera(settings.values.value))
    private val currentRest = mutableStateOf(true)
    private val currentArea = mutableStateOf(ViewArea(currentCamera.value.center, currentCamera.value.zoom, 0.0, 0.0))

    override val camera: State<Camera> = currentCamera
    override val atRest: State<Boolean> = currentRest
    override val area: State<ViewArea> = currentArea

    override fun listen(listener: () -> Unit): Cancellable = Cancellable {}

    /** Puts the camera there at once. */
    fun moveTo(camera: Camera) {}

    /** Moves the camera there with the motion of LOOK-4 (300 ms; at once with reduced motion). */
    fun animateTo(camera: Camera) {}

    /**
     * Zooms by [levels] (a double tap: 1, LOOK-5's `Zoom out`: −1) about the point [focusDxPt],
     * [focusDyPt] from the view's centre, keeping that point where it is (VIEW-6).
     */
    fun zoomBy(levels: Double, focusDxPt: Double = 0.0, focusDyPt: Double = 0.0) {}

    /** The map view's size in pt, from its layout. */
    fun setViewSize(widthPt: Double, heightPt: Double) {}
}
