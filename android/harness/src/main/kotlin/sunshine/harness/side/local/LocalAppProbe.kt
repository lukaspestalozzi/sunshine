package sunshine.harness.side.local

import android.app.Activity
import android.app.Application
import android.app.Notification
import android.app.NotificationChannel
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.res.Configuration
import android.os.Build
import android.os.Bundle
import android.view.View
import android.view.ViewGroup
import android.view.WindowInsets
import android.view.WindowManager
import android.view.accessibility.AccessibilityManager
import androidx.lifecycle.Lifecycle
import java.lang.ref.WeakReference
import java.util.Locale
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import sunshine.app.AppGraph
import sunshine.app.platform.Cancellable
import sunshine.app.state.Page
import sunshine.app.ui.MainActivity
import sunshine.core.Camera
import sunshine.harness.app.HarnessPlatform
import sunshine.harness.app.SimulatedClock
import sunshine.harness.device.Device
import sunshine.harness.run.StepFailed
import sunshine.harness.side.ActivityState
import sunshine.harness.side.AppProbe
import sunshine.harness.side.WindowState
import sunshine.harness.ui.Fonts
import sunshine.harness.ui.Timing
import sunshine.harness.world.Horizons
import sunshine.harness.world.RequestChecks

/** [AppProbe] in the app's own process: the application, its graph and its activity read directly. */
class LocalAppProbe(private val device: LocalDevice, private val platform: () -> HarnessPlatform?) : AppProbe {
    private val app get() = device.process.app

    private var lastGraph: WeakReference<AppGraph>? = null
    private var lastGraphId = 0L

    override fun camera(): Camera = device.main.run { app.graph.camera.camera.value }

    override fun overlayOpacityPercent(): Int = device.main.run { app.graph.settings.values.value.overlayOpacityPercent }

    override fun page(): Page? = graphNow()?.let { g -> device.main.run { g.router.page.value } }

    @Synchronized
    override fun graphId(): Long? {
        val graph = graphNow() ?: return null
        if (lastGraph?.get() !== graph) {
            lastGraph = WeakReference(graph)
            lastGraphId++
        }
        return lastGraphId
    }

    /** The app's graph as built, without building one. */
    private fun graphNow(): AppGraph? = LocalGraph.of(app)

    override fun watchCreations(created: (launch: Boolean, graph: Long?) -> Unit): () -> Unit {
        val application = app
        val callbacks = object : Callbacks() {
            override fun onActivityPreCreated(activity: Activity, savedInstanceState: Bundle?) {
                created(savedInstanceState == null, graphId())
            }
        }
        application.registerActivityLifecycleCallbacks(callbacks)
        return { application.unregisterActivityLifecycleCallbacks(callbacks) }
    }

    override fun regionStatusLines(): List<String>? {
        val state = app.graph.regionsState
        val method = try {
            state.javaClass.getMethod("statusLines")
        } catch (e: NoSuchMethodException) {
            return null
        }
        @Suppress("UNCHECKED_CAST")
        return method.invoke(state) as List<String>
    }

    override fun activity(): ActivityState? = device.process.activity?.let {
        ActivityState(it.isFinishing, it is MainActivity, it.lifecycle.currentState.name)
    }

    override fun keepsScreenOn(): Boolean {
        val process = device.process
        val activity = process.activity
        return process.running && process.inFront && activity != null && device.main.run {
            val window = activity.window
            window.attributes.flags and WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON != 0 ||
                keepsOn(window.peekDecorView())
        }
    }

    private fun keepsOn(view: View?): Boolean {
        if (view == null || !view.isShown) return false
        if (view.keepScreenOn) return true
        if (view is ViewGroup) for (i in 0 until view.childCount) if (keepsOn(view.getChildAt(i))) return true
        return false
    }

    override fun locale(): Locale? = device.main.run { device.process.activity?.resources?.configuration?.locales?.get(0) }

    override fun landscape(): Boolean = app.resources.configuration.orientation == Configuration.ORIENTATION_LANDSCAPE

    override fun touchExploration(): Boolean {
        val manager = app.getSystemService(Context.ACCESSIBILITY_SERVICE) as? AccessibilityManager ?: return false
        return manager.isEnabled && manager.isTouchExplorationEnabled
    }

    override fun packageName(): String = app.packageName

    override fun placeholders(): Map<String, String> = RequestChecks.placeholders(app)

    override fun fonts(): List<Fonts.Bundled> = Fonts.bundled(app)

    override fun applyHorizons(horizons: Horizons) = horizons.applyTo(app.graph.overrides)

    override fun reachHorizons(horizons: Horizons, s: SimulatedClock) {
        val application = app
        // The hook is this scenario's while the process's platform is on its S, or is the one it built (the seam's clock, 3a.4).
        LocalHorizons.reach(application, horizons) { application.platform.clock === s || application.platform === platform() }
    }

    override fun rebuildGraph(horizons: Horizons) {
        device.main.run {
            val graph = app.rebuildGraph()
            horizons.applyTo(graph.overrides)
        }
    }

    override fun endProcess() {
        device.main.run { app.endProcess() }
    }

    override fun works(): Timing.Starter {
        val built = platform() ?: throw StepFailed("the app's platform is not built, so its works cannot run")
        val application = app
        val starter = Timing.standInFor(built) ?: Timing.Starter { w, v, done -> application.graph.works.start(w, v, done) }
        return Timing.Starter { w, v, done ->
            val handle = device.main.run { starter.start(w, v, done) }
            Cancellable { device.main.run { handle.cancel() } }
        }
    }

    override fun reducedMotion(): Boolean = device.main.run { platform()?.device?.reducedMotion() ?: false }

    override fun inTouchMode(): Boolean? {
        val decor = device.process.activity?.window?.peekDecorView() ?: return null
        return device.main.run { decor.isInTouchMode }
    }

    override fun windowInsets(): Device.InsetsPx {
        val activity = device.process.activity ?: return Device.InsetsPx(0, 0, 0, 0)
        return device.main.run {
            val root = activity.window?.decorView?.rootWindowInsets ?: return@run Device.InsetsPx(0, 0, 0, 0)
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                val i = root.getInsets(WindowInsets.Type.systemBars() or WindowInsets.Type.displayCutout())
                Device.InsetsPx(i.top, i.bottom, i.left, i.right)
            } else {
                @Suppress("DEPRECATION")
                Device.InsetsPx(
                    root.systemWindowInsetTop,
                    root.systemWindowInsetBottom,
                    root.systemWindowInsetLeft,
                    root.systemWindowInsetRight
                )
            }
        }
    }

    override fun windowState(): WindowState = device.main.run {
        val a = device.process.activity
        WindowState(
            app = Configuration(app.resources.configuration),
            activity = a?.resources?.configuration?.let { Configuration(it) },
            visible = a != null && a.lifecycle.currentState.isAtLeast(Lifecycle.State.STARTED),
            taskId = a?.taskId,
            multiWindow = a?.isInMultiWindowMode == true,
            bounds = if (a != null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) a.windowManager.currentWindowMetrics.bounds else null
        )
    }

    override fun progressNotification(): Notification? = AppNotices.progress(app)

    override fun notificationChannel(id: String): NotificationChannel? = AppNotices.channel(app, id)

    override fun declaredForegroundTypes(): String? = AppNotices.declaredForegroundTypes(app)

    override fun drainMain() {
        device.main.run { Unit }
        device.main.drain()
    }

    /** The receiver of [listenZone] and the latch that it counts down. */
    private var zone: Pair<BroadcastReceiver, CountDownLatch>? = null

    override fun listenZone(id: String?) {
        zone?.let { app.unregisterReceiver(it.first) }
        zone = null
        if (id == null) return
        val heard = CountDownLatch(1)
        val receiver =
            object : BroadcastReceiver() {
                override fun onReceive(context: Context, intent: Intent) {
                    if (intent.getStringExtra(EXTRA_TIME_ZONE) == id) heard.countDown()
                }
            }
        app.registerReceiver(receiver, IntentFilter(Intent.ACTION_TIMEZONE_CHANGED), Context.RECEIVER_NOT_EXPORTED)
        zone = receiver to heard
    }

    override fun zoneHeard(ms: Long): Boolean {
        val heard = zone?.second ?: return false
        if (!heard.await(ms, TimeUnit.MILLISECONDS)) return false
        // The app's receivers, registered before this one, have had theirs; the main thread runs what they posted.
        drainMain()
        return true
    }

    internal abstract class Callbacks : Application.ActivityLifecycleCallbacks {
        override fun onActivityCreated(activity: Activity, savedInstanceState: Bundle?) {}

        override fun onActivityStarted(activity: Activity) {}

        override fun onActivityResumed(activity: Activity) {}

        override fun onActivityPaused(activity: Activity) {}

        override fun onActivityStopped(activity: Activity) {}

        override fun onActivitySaveInstanceState(activity: Activity, outState: Bundle) {}

        override fun onActivityDestroyed(activity: Activity) {}
    }

    private companion object {
        const val EXTRA_TIME_ZONE = "time-zone"
    }
}
