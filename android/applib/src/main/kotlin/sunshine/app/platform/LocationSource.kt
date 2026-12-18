package sunshine.app.platform

import android.app.Activity
import androidx.activity.ComponentActivity

/** The app's location access (POS-2, ANDROID-2). */
enum class Access { NONE, APPROXIMATE, PRECISE }

/** A position that the platform reported: degrees, its accuracy in m if it gave one, and its heading if any. */
data class Position(val lat: Double, val lon: Double, val accuracyM: Double?, val headingDeg: Double? = null)

/**
 * The platform's location service (ANDROID-3: not Google Play services) and its permission
 * (POS-2, POS-5). Called on the main thread.
 */
interface LocationSource {
    fun access(): Access

    /** True when a request for access would show the platform's dialog, false when the platform remembers a refusal. */
    fun wouldAsk(activity: Activity): Boolean

    /** Asks for precise and approximate access in one request (D8 7); [onAnswer] gets the access then. */
    fun ask(activity: ComponentActivity, onAnswer: (Access) -> Unit)

    /** Whether the device's location is switched on. */
    fun switchedOn(): Boolean

    /** Starts positions at the highest accuracy, at most one a second (POS-5), on the main thread. */
    fun start(onPosition: (Position) -> Unit): Cancellable
}
