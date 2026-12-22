package sunshine.agent

import android.app.Activity
import android.content.Intent
import androidx.core.app.CoreComponentFactory
import sunshine.harness.stub.StubActivity
import sunshine.harness.stub.StubApp

/**
 * The self-test's stub in the agent build (change emulator-driver, D9, O10, R11): while a stage
 * is set ([StubApp.current], from the start state), the app's `MainActivity` is created as a
 * [StubActivity], so that no code of the app's activity runs. The manifest's entry, the task and
 * the launcher's intent stay `MainActivity`'s, so the lifecycle's self-tests act on the real
 * component. It extends AndroidX's factory, which the merged manifest names otherwise.
 */
class AgentComponentFactory : CoreComponentFactory() {
    override fun instantiateActivity(cl: ClassLoader, className: String, intent: Intent?): Activity =
        if (className == MAIN_ACTIVITY && StubApp.current != null) StubActivity() else super.instantiateActivity(cl, className, intent)

    private companion object {
        const val MAIN_ACTIVITY = "sunshine.app.ui.MainActivity"
    }
}
