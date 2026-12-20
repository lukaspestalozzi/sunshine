package sunshine.harness.side.local

import android.view.View
import android.view.ViewGroup
import android.view.inspector.WindowInspector
import androidx.compose.ui.platform.ViewRootForTest
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.findViewTreeLifecycleOwner

/**
 * The Compose roots of the app's windows read from the views (change emulator-driver, O9, R6):
 * what the agent reads, where Compose's test API is not there. The windows come from
 * `WindowInspector.getGlobalWindowViews()` (API 29), in the order in which they were added (the
 * activity's first, dialogs and popups later); a window's Compose roots in the order of its views.
 * Called on the main thread.
 */
object ViewRoots {
    /** The root views of the process's windows, in the order in which they were added. */
    fun windows(): List<View> = WindowInspector.getGlobalWindowViews().toList()

    /** Every Compose root of the process's windows. */
    fun compose(): List<ViewRootForTest> = windows().flatMap { found(it) }

    /**
     * The Compose roots that the app shows: those whose lifecycle is at least started, so also the
     * activity's while a window of the platform pauses it (R6); none of an activity that stopped or
     * ended.
     */
    fun shown(): List<ViewRootForTest> = compose().filter { root ->
        root.view.findViewTreeLifecycleOwner()?.lifecycle?.currentState?.isAtLeast(Lifecycle.State.STARTED) == true
    }

    private fun found(view: View): List<ViewRootForTest> {
        if (view is ViewRootForTest) return listOf(view)
        if (view !is ViewGroup) return emptyList()
        return (0 until view.childCount).flatMap { found(view.getChildAt(it)) }
    }
}
