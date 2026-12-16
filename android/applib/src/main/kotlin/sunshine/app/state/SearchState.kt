package sunshine.app.state

import androidx.compose.runtime.State
import androidx.compose.runtime.mutableStateOf
import sunshine.app.data.AppService
import sunshine.app.data.Connectivity
import sunshine.app.data.Photon
import sunshine.app.data.Places
import sunshine.app.data.Settings
import sunshine.app.platform.Platform

/**
 * The search (FIND-1 to FIND-7): typing with the pause of the website's decision 4 on the app's
 * clock, one request at a time, saved answers by their age, the notice line, coordinates, the
 * results and choosing one. Package 24 writes the body and its other members.
 */
class SearchState(
    private val platform: Platform,
    private val photon: Photon,
    private val places: Places,
    private val settings: Settings,
    private val connectivity: Connectivity,
    private val router: Router,
    private val camera: CameraState
) : AppService {
    private val currentText = mutableStateOf("")

    /** The search field's text (FIND-1). */
    val text: State<String> = currentText

    /** The user typed: the field now holds [text]. */
    fun type(text: String) {
        currentText.value = text
    }
}
