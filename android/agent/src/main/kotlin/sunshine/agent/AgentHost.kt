package sunshine.agent

import android.app.Service
import android.content.Intent
import android.os.Binder
import android.os.IBinder

/**
 * The timing steps' cold start without an activity (change emulator-driver, 4.8): the driver binds
 * this service, which starts the app's process and keeps it out of the cached state while the
 * driver holds the binding. A process without an activity, service or receiver in use is cached;
 * the platform freezes a cached process about 10 s later, and when the seam's calls of a
 * measurement keep it from freezing, ends it ("excessive binder traffic during cached", seen on
 * API 37). In the in-process runner the instrumentation held the process out of the cached state
 * the same way. The binding serves nothing: the agent's own channel to the driver is the attach (D3).
 */
class AgentHost : Service() {
    private val binder = Binder()

    override fun onBind(intent: Intent?): IBinder = binder
}
