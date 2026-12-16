package sunshine.app.ui

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import sunshine.app.AppGraph
import sunshine.app.SunshineApplication

/**
 * The app's one activity (design D3): edge to edge (design D8 5), the shell of [App] over the
 * graph of the process. It is not created again when the window changes (the manifest's
 * `configChanges`). Back on the map closes it, so that the next start is a launch (ANDROID-3).
 * Package 18 writes the saved state (VIEW-4) and the start window.
 */
class MainActivity : ComponentActivity() {
    private val graph: AppGraph get() = (application as SunshineApplication).graph

    override fun onCreate(savedInstanceState: Bundle?) {
        enableEdgeToEdge()
        super.onCreate(savedInstanceState)
        val graph = graph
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
