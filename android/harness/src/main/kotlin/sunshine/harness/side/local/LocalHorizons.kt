package sunshine.harness.side.local

import android.app.Activity
import android.app.Application
import android.os.Bundle
import sunshine.app.SunshineApplication
import sunshine.app.ui.MainActivity
import sunshine.harness.world.Horizons

/** How what the world states about horizons and the sun reaches each graph that a launch builds (`AppProbe.reachHorizons`). */
object LocalHorizons {
    /**
     * From now on, before each of the app's activities (`MainActivity`, not the self-test's stub)
     * is created in [app], writes what [horizons] states into the graph of the process (which
     * this builds, as the activity would a moment later): so every graph that a launch builds,
     * also after a process end, has it before the app can compute anything. Once per world
     * ([Horizons.claimReach]); while [current] is false (a hook left from another scenario in the
     * same process) the hook removes itself.
     */
    fun reach(app: Application, horizons: Horizons, current: () -> Boolean) {
        if (!horizons.claimReach()) return
        app.registerActivityLifecycleCallbacks(Hook(app, horizons, current))
    }

    private class Hook(private val app: Application, private val horizons: Horizons, private val current: () -> Boolean) :
        LocalAppProbe.Callbacks() {
        override fun onActivityPreCreated(activity: Activity, savedInstanceState: Bundle?) {
            if (activity !is MainActivity) return
            if (!current()) {
                app.unregisterActivityLifecycleCallbacks(this)
                return
            }
            horizons.applyTo((activity.application as SunshineApplication).graph.overrides)
        }
    }
}
