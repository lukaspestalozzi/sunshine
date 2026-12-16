package sunshine.app.ui

import android.graphics.Color
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.SystemBarStyle
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import sunshine.app.AppGraph
import sunshine.app.SunshineApplication
import sunshine.app.state.Saved

/**
 * The app's one activity (design D3).
 *
 * - **Edge to edge** (design D8 5): the window draws under the system bars, whose icons stay dark
 *   on the app's light surfaces also when the device's dark mode is on (LOOK-1).
 * - **The start window** (design D8 11) is the platform's, from the window's theme in `:app`: the
 *   launcher icon on Fog; the first frame is the map screen in its loading state.
 * - It is not created again when the window changes (the manifest's `configChanges`): Compose takes
 *   each new configuration in place, and nothing the user chose or typed is lost (VIEW-4).
 * - **Saved state** (VIEW-4): [Saved] writes the app's state into the activity's saved state; a
 *   start with that state (the platform ended the process in the background) puts it back before
 *   the first frame and is no launch. Every other start is a launch (VIEW-5, ANDROID-3).
 * - **Back on the map** closes the activity (`finish`), so that the next start is a launch on
 *   every Android version (ANDROID-3); the shell decides when ([App]).
 */
class MainActivity : ComponentActivity() {
    private val graph: AppGraph get() = (application as SunshineApplication).graph

    override fun onCreate(savedInstanceState: Bundle?) {
        enableEdgeToEdge(
            statusBarStyle = SystemBarStyle.light(Color.TRANSPARENT, Color.TRANSPARENT),
            navigationBarStyle = SystemBarStyle.light(Color.TRANSPARENT, Color.TRANSPARENT)
        )
        super.onCreate(savedInstanceState)
        val graph = graph
        val saved = Saved(graph.router, graph.camera, graph.selection, graph.overlay)
        savedStateRegistry.consumeRestoredStateForKey(Saved.KEY)?.let { saved.restore(it) }
        savedStateRegistry.registerSavedStateProvider(Saved.KEY) { saved.save() }
        setContent { App(graph, onLeave = { finish() }) }
    }

    override fun onStart() {
        super.onStart()
        graph.onForeground()
        graph.keepScreenOn.attach(this)
    }

    override fun onStop() {
        graph.keepScreenOn.detach(this)
        graph.onBackground()
        super.onStop()
    }
}
