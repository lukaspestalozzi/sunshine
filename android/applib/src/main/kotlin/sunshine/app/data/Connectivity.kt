package sunshine.app.data

import androidx.compose.runtime.State
import androidx.compose.runtime.mutableStateOf
import sunshine.app.platform.Cancellable
import sunshine.app.platform.Platform

/**
 * Online or offline as the app uses it (STATE-2, ANDROID-3), from the platform's
 * `ConnectivitySource`. Package 17 writes the body; until then the app counts as online.
 */
class Connectivity(private val platform: Platform) : AppService {
    private val current = mutableStateOf(true)

    /** Whether the device is online: its default network has validated internet access (ANDROID-3). */
    val online: State<Boolean> = current

    /** Calls [onChange] on the main thread after each change of [online]. */
    fun listen(onChange: () -> Unit): Cancellable = Cancellable {}
}
