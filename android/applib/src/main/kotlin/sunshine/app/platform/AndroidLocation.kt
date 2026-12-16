package sunshine.app.platform

import android.app.Activity
import android.content.Context
import androidx.activity.ComponentActivity

/**
 * The platform's `LocationManager` and the permission's dialog (ANDROID-3, POS-2, POS-5).
 *
 * Package 28 fills the body. Until then the app has no access, never asks, and gets no position.
 */
class AndroidLocation(private val context: Context, private val tasks: Tasks) : LocationSource {
    override fun access(): Access = Access.NONE

    override fun wouldAsk(activity: Activity): Boolean = false

    override fun ask(activity: ComponentActivity, onAnswer: (Access) -> Unit) {
        tasks.post("location: not yet built") { onAnswer(Access.NONE) }
    }

    override fun switchedOn(): Boolean = false

    override fun start(onPosition: (Position) -> Unit): Cancellable = Cancellable {}
}
