package sunshine.harness.stub

import android.app.Activity
import android.app.Application
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.res.Configuration
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import android.text.format.DateFormat
import android.view.accessibility.AccessibilityManager
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import androidx.test.runner.lifecycle.ActivityLifecycleMonitorRegistry
import androidx.test.runner.lifecycle.Stage
import androidx.work.Constraints
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.Worker
import androidx.work.WorkerParameters
import androidx.work.workDataOf
import java.util.Locale
import java.util.TimeZone
import java.util.WeakHashMap
import sunshine.harness.app.HarnessPlatform
import sunshine.harness.run.JsonObject

/**
 * The stub's actions on the device (package 08), for the self-test of steps 2, 44 to 49, 55 to
 * 59, 61, 209, 210 and 254: the stub reads what the platform gives an app and appends it to its
 * elements, which outlive the app's process (they belong to the self-test):
 *
 * - `{"device": "config", "into": id}`: the activity's configuration, `config=<w>x<h>dp,<dpi>dpi,
 *   font=<scale>,<day|night>,<language tag>,<port|land>`;
 * - `{"device": "insets", "into": id}`: the system bars' insets that reach the activity's window, in
 *   px, `insets=T<top>,B<bottom>,L<left>,R<right>`;
 * - `{"device": "settings", "into": id}`: `motion=<animator scale> reader=<on|off> clock=<12|24>`;
 * - `{"device": "zone", "into": id}`: `zone=<the app's zone (S)>/<the device's zone>`;
 * - `{"device": "watch-zone", "into": id}`: from now on appends `changed:<zone>` for each broadcast
 *   of a new time zone; `{"device": "refresh-zone"}`: the app takes the device's zone, as the app
 *   does when it returns to the front (CLOCK-1);
 * - `{"device": "lifecycle", "into": id}`: from now on appends each lifecycle callback of the
 *   app's activities: `created` (`created+state` with a saved state), `started`, `resumed`,
 *   `paused`, `stopped`, `saved`, `destroyed`;
 * - `{"device": "version", "into": id}`: the installed app's version code, `version=<n>`;
 * - `{"work": "enqueue", "tag": t, "needs-network"?: true, "needs-storage"?: true, "into": id}`: enqueues
 *   background work with these constraints (a network, storage not low), which appends `ran:<t>`
 *   when the platform runs it.
 *
 * A watch is registered once per stub, however often the launch's actions run.
 */
internal object StubLifecycle {
    private val watches = WeakHashMap<StubApp, MutableSet<String>>()

    /** Runs [a] when it is one of these actions; false when it is not. */
    fun act(stub: StubApp, a: JsonObject, platform: HarnessPlatform, context: Context): Boolean {
        when {
            a.has("device") -> device(stub, a, platform, context)
            a.has("work") -> work(a, context)
            else -> return false
        }
        return true
    }

    private fun device(stub: StubApp, a: JsonObject, platform: HarnessPlatform, context: Context) {
        val into = if (a.has("into")) a.string("into") else null
        when (val what = a.string("device")) {
            "config" -> append(stub, into!!, config(activity()?.resources?.configuration ?: context.resources.configuration))

            "insets" -> {
                val decor =
                    activity()?.window?.peekDecorView()
                        ?: throw IllegalStateException("the stub reads its insets only while its window exists")
                val i = ViewCompat.getRootWindowInsets(decor)?.getInsets(WindowInsetsCompat.Type.systemBars())
                append(stub, into!!, i?.let { "insets=T${it.top},B${it.bottom},L${it.left},R${it.right}" } ?: "insets=none")
            }

            "settings" -> {
                val motion = Settings.Global.getFloat(context.contentResolver, Settings.Global.ANIMATOR_DURATION_SCALE, 1f)
                val manager = context.getSystemService(AccessibilityManager::class.java)
                val reader = manager != null && manager.isEnabled && manager.isTouchExplorationEnabled
                val clock = if (DateFormat.is24HourFormat(context)) 24 else 12
                append(stub, into!!, "motion=$motion reader=${if (reader) "on" else "off"} clock=$clock")
            }

            "zone" -> append(stub, into!!, "zone=${platform.clock.zone().id}/${TimeZone.getDefault().id}")

            "refresh-zone" -> platform.clock.refreshZone()

            "watch-zone" -> once(stub, what, a) { registerZone(stub, into!!, context) }

            "lifecycle" -> once(stub, what, a) {
                val app = context.applicationContext as Application
                app.registerActivityLifecycleCallbacks(Recorder(app, stub, into!!))
            }

            "version" -> {
                val info = context.packageManager.getPackageInfo(context.packageName, 0)
                append(stub, into!!, "version=${info.longVersionCode}")
            }

            else -> throw IllegalArgumentException("the stub has no device action $what")
        }
    }

    private fun work(a: JsonObject, context: Context) {
        when (val what = a.string("work")) {
            "enqueue" -> {
                val tag = a.string("tag")
                val constraints =
                    Constraints
                        .Builder()
                        .setRequiredNetworkType(
                            if (a.has("needs-network") &&
                                a.boolean("needs-network")
                            ) {
                                NetworkType.CONNECTED
                            } else {
                                NetworkType.NOT_REQUIRED
                            }
                        )
                        .setRequiresStorageNotLow(a.has("needs-storage") && a.boolean("needs-storage"))
                        .build()
                val request =
                    OneTimeWorkRequestBuilder<StubWorker>()
                        .addTag(tag)
                        .setConstraints(constraints)
                        .setInputData(workDataOf(StubWorker.TAG to tag, StubWorker.INTO to a.string("into")))
                        .build()
                WorkManager.getInstance(context).enqueue(request)
            }

            else -> throw IllegalArgumentException("the stub has no work action $what")
        }
    }

    /** Appends [word] to the element [id] of the stub that runs now, on the main thread. */
    fun appendNow(id: String, word: String) {
        Handler(Looper.getMainLooper()).post { StubApp.current?.let { append(it, id, word) } }
    }

    private fun config(c: Configuration): String {
        val night = c.uiMode and Configuration.UI_MODE_NIGHT_MASK == Configuration.UI_MODE_NIGHT_YES
        val land = c.orientation == Configuration.ORIENTATION_LANDSCAPE
        val locale = c.locales[0] ?: Locale.ROOT
        return "config=${c.screenWidthDp}x${c.screenHeightDp}dp,${c.densityDpi}dpi,font=${c.fontScale}," +
            "${if (night) "night" else "day"},${locale.toLanguageTag()},${if (land) "land" else "port"}"
    }

    private fun once(stub: StubApp, what: String, action: JsonObject?, register: () -> Unit) {
        val done = watches.getOrPut(stub) { HashSet() }
        if (!done.add(what)) return
        register()
        // A watch outlives the app's process with the stub's state (D9): a new process registers it again.
        action?.let { stub.watched(it) }
    }

    /** Appends `changed:<zone>` to [into] for each broadcast of a new time zone while [stub] is the self-test's stub. */
    private fun registerZone(stub: StubApp, into: String, context: Context) {
        val receiver =
            object : BroadcastReceiver() {
                override fun onReceive(c: Context, intent: Intent) {
                    if (StubApp.current === stub) append(stub, into, "changed:${intent.getStringExtra("time-zone")}")
                }
            }
        context.applicationContext.registerReceiver(receiver, IntentFilter(Intent.ACTION_TIMEZONE_CHANGED), Context.RECEIVER_NOT_EXPORTED)
    }

    /**
     * A watch that an earlier process of the scenario registered ([action]), registered again in
     * this process's new stub (change emulator-driver D9): before its activity is created, as the
     * stub of the in-process run keeps its watches across an end that a ghost models.
     */
    fun rewatch(stub: StubApp, action: JsonObject, context: Context) {
        val into = action.string("into")
        when (val what = action.string("device")) {
            "watch-zone" -> once(stub, what, null) { registerZone(stub, into, context) }

            "lifecycle" -> once(stub, what, null) {
                val app = context.applicationContext as Application
                app.registerActivityLifecycleCallbacks(Recorder(app, stub, into))
            }

            else -> throw IllegalArgumentException("the stub keeps no watch $what")
        }
    }

    /** The stub's activity, as the test's lifecycle monitor knows it. */
    private fun activity(): Activity? {
        check(Looper.myLooper() == Looper.getMainLooper()) { "the stub acts on the main thread" }
        StubApp.activityLookup?.let { return it() }
        val monitor = ActivityLifecycleMonitorRegistry.getInstance()
        for (stage in listOf(Stage.RESUMED, Stage.STARTED, Stage.PAUSED, Stage.STOPPED, Stage.CREATED)) {
            monitor.getActivitiesInStage(stage).firstOrNull()?.let { return it }
        }
        return null
    }

    private fun append(stub: StubApp, id: String, word: String) {
        val e = stub.elements[id] ?: StubApp.Element()
        stub.elements[id] = e.copy(text = if (e.text.isEmpty()) word else "${e.text} $word")
    }

    /** Appends the activities' lifecycle callbacks while [stub] is the self-test's stub. */
    private class Recorder(private val app: Application, private val stub: StubApp, private val into: String) :
        Application.ActivityLifecycleCallbacks {
        private fun record(word: String) {
            if (StubApp.current !== stub) {
                app.unregisterActivityLifecycleCallbacks(this)
                return
            }
            append(stub, into, word)
        }

        override fun onActivityCreated(activity: Activity, savedInstanceState: Bundle?) =
            record(if (savedInstanceState != null) "created+state" else "created")

        override fun onActivityStarted(activity: Activity) = record("started")

        override fun onActivityResumed(activity: Activity) = record("resumed")

        override fun onActivityPaused(activity: Activity) = record("paused")

        override fun onActivityStopped(activity: Activity) = record("stopped")

        override fun onActivitySaveInstanceState(activity: Activity, outState: Bundle) = record("saved")

        override fun onActivityDestroyed(activity: Activity) = record("destroyed")
    }
}

/** The stub's background work: appends `ran:<tag>` to its element when the platform runs it. */
class StubWorker(context: Context, params: WorkerParameters) : Worker(context, params) {
    override fun doWork(): Result {
        StubLifecycle.appendNow(inputData.getString(INTO) ?: return Result.failure(), "ran:${inputData.getString(TAG)}")
        return Result.success()
    }

    companion object {
        const val TAG = "tag"
        const val INTO = "into"
    }
}
