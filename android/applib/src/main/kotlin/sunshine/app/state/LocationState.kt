package sunshine.app.state

import androidx.activity.ComponentActivity
import androidx.compose.runtime.State
import androidx.compose.runtime.mutableStateOf
import sunshine.app.data.AppService
import sunshine.app.platform.Platform
import sunshine.app.platform.Position

/** The location button's states (POS-1). */
enum class LocationMode { IDLE, WAITING, READY }

/**
 * The user's position (POS-1 to POS-5): idle, waiting, ready; a position fresh for 30 s (the
 * website's decision 3), the last known one, updates stopped in the background and resumed at the
 * return. Package 28 writes the body; until then the button stays idle.
 */
class LocationState(private val platform: Platform) : AppService {
    private val currentMode = mutableStateOf(LocationMode.IDLE)
    private val currentPosition = mutableStateOf<Position?>(null)
    private val currentFresh = mutableStateOf(false)

    val mode: State<LocationMode> = currentMode

    /** The latest position taken from the platform's updates (POS-4); null before the first. */
    val position: State<Position?> = currentPosition

    /** Whether [position] is fresh (POS-4). */
    val fresh: State<Boolean> = currentFresh

    /** A tap of the location button (POS-1, POS-2): may ask for access through the activity. */
    fun tap(activity: ComponentActivity) {}
}
