package sunshine.harness.side.local

import android.content.Context
import androidx.test.core.app.ApplicationProvider
import java.util.IdentityHashMap
import sunshine.app.AppGraph
import sunshine.app.SunshineApplication

/** The app's object graph as the harness reads it in the app's own process, without building one. */
object LocalGraph {
    /** `SunshineApplication`'s field that holds the built graph, read without building one. */
    internal val FIELD: java.lang.reflect.Field? =
        SunshineApplication::class.java.declaredFields.firstOrNull { it.type == AppGraph::class.java }?.also { it.isAccessible = true }

    /** The graph that [app] has built, or null when it has none. */
    fun of(app: SunshineApplication): AppGraph? = try {
        FIELD?.get(app) as? AppGraph
    } catch (e: ReflectiveOperationException) {
        null
    }

    /**
     * The sampler of the app's process (step 175 "within each launch"; `RequestLog.process`): the
     * app's object graph, the one thing that a process end drops and a new launch builds again
     * (`SunshineApplication`, design D3), numbered from 1 in the order in which requests meet them.
     * It reads the graph without building it. 0 where no app runs (a unit test without one) or no
     * graph is built yet; all such requests count as one launch, which makes the window stricter,
     * never looser.
     */
    fun processes(): () -> Int {
        val numbers = IdentityHashMap<Any, Int>()
        return sample@{
            val app =
                try {
                    ApplicationProvider.getApplicationContext<Context>() as? SunshineApplication
                } catch (e: IllegalStateException) {
                    null
                } ?: return@sample 0
            val graph = FIELD?.get(app) ?: return@sample 0
            synchronized(numbers) { numbers.getOrPut(graph) { numbers.size + 1 } }
        }
    }
}
