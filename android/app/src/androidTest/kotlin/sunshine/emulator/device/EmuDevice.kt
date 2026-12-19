package sunshine.emulator.device

import android.app.Instrumentation
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.view.View
import android.view.WindowInsets
import androidx.test.platform.app.InstrumentationRegistry
import java.util.TimeZone
import java.util.concurrent.CompletableFuture
import java.util.concurrent.ExecutionException
import java.util.concurrent.TimeUnit
import java.util.concurrent.TimeoutException
import java.util.concurrent.atomic.AtomicBoolean
import java.util.concurrent.atomic.AtomicLong
import sunshine.harness.device.Device
import sunshine.harness.run.AppEnded
import sunshine.harness.run.Carry
import sunshine.harness.run.StepFailed
import sunshine.harness.world.World

/**
 * The device of the emulator run (design D5.2, D6.2, D6.3): the platform itself, driven and read
 * from inside the app's process, where the instrumentation runs the harness. One scenario, one
 * process: `emulator-run.mjs` starts an instrumentation per scenario after `pm clear`.
 *
 * Package 33 writes the base: the main thread, the app's process and activity ([EmuAppProcess],
 * D9 gap 1), the screen ([EmuScreen]) and the shell ([EmuShell]); package 32 the other parts: the
 * window and the settings ([EmuWindow]), the network ([EmuRadio], D9 gap 2), location and the
 * permission dialogs ([EmuPositions], [EmuDialog]), the job scheduler ([EmuJobs]), the
 * notifications ([EmuNotices]), the installed app ([EmuInstalled]), what the app opened
 * ([EmuOpened]) and the files ([EmuFiles]). [start] readies them; [finish] sets back what the
 * scenario changed on the device, since `emulator-run.mjs` resets only part of it.
 *
 * The harness runs on the instrumentation's thread, not on the main thread, which runs by itself
 * ([EmuMainThread]). An exception of the app's code on the main thread would end the main thread's
 * loop and leave every later wait of the harness hanging; [MainRescue] keeps the loop running and
 * hands the exception to the scenario's run, which fails the step as the app's end (STEPS.md
 * 4.7). The process is ended by the host after the instrumentation, as after every scenario.
 */
class EmuDevice : Device {
    override val kind = Device.Kind.EMULATOR

    val instrumentation: Instrumentation = InstrumentationRegistry.getInstrumentation()

    /** Shell commands as the shell user (`UiAutomation`). */
    val shell = EmuShell()

    override val main = EmuMainThread()
    override val process = EmuAppProcess(this)
    override val screen = EmuScreen(this)
    override val window = EmuWindow(this)
    override val radio = EmuRadio(this)
    override val positions = EmuPositions(this)
    val compass = EmuCompass(this)
    override val jobs = EmuJobs(this)
    override val notices = EmuNotices(this)
    override val installed = EmuInstalled(this)
    override val opened = EmuOpened(this)
    override val files = EmuFiles(this)

    /** The scenario's world, from [start] to [finish]. */
    var world: World? = null
        private set

    private var zoneBefore: TimeZone? = null

    init {
        MainRescue.install()
    }

    override fun start(world: World) {
        this.world = world
        partsMs.clear()
        // The process's zone (STEPS.md 4.1), as on the JVM: nothing of the app reads it directly
        // (it reads S's zone); set so that the platform's own formats agree. The device's own zone
        // is the emulator's (emulator.sh starts it in Europe/Zurich); step 2 changes it (EmuWindow).
        window.start()
        zoneBefore = TimeZone.getDefault()
        TimeZone.setDefault(TimeZone.getTimeZone(world.clock.deviceZone))
        process.start()
        opened.start()
        positions.start()
        compass.start()
        // The touch mode is the display's: a scenario before this one may have left it with keys.
        instrumentation.setInTouchMode(true)
    }

    /**
     * What a real end of the app's process carries (change `emulator-real-ends`, D3): the last
     * position. A part that holds what a new phase cannot take up fails by name: a changed window or
     * setting (the next phase's start would take it for the scenario's own), a reported heading,
     * background work of the app (WorkManager's test mode lives in this process), a refused
     * foreground job, a forced storage condition, a network other than online. What the app asked
     * the platform to open is the process's own, as the hook is: a new process starts without.
     */
    override fun carry(): Map<String, Any?> {
        val problem = window.carryProblem()
            ?: compass.carryProblem()
            ?: jobs.carryProblem()
            ?: files.carryProblem()
            ?: radio.carryProblem()
        if (problem != null) throw IllegalStateException(problem)
        return linkedMapOf("positions" to positions.carry())
    }

    override fun resume(carried: Map<String, Any?>) {
        @Suppress("UNCHECKED_CAST")
        positions.resume(carried["positions"] as Map<String, Any?>)
    }

    override fun keptState(saved: String?) {
        EmuGhosts.restore = saved?.let { Carry.unparcel(it, process.app.classLoader) }
    }

    override fun evidence(): String? = try {
        "dumpsys location:\n" + shell.run("dumpsys", "location").out
    } catch (e: Exception) {
        "dumpsys location could not be read: $e\n"
    }

    /** The keyboard's motion last seen, and since when (`System.nanoTime`), for [platformMotion]'s bound. */
    private var motion: String? = null
    private var motionSince = 0L

    override fun platformMotion(): String? = keyboard() ?: compass.motion()

    /** The on-screen keyboard's motion ([keyboardMotion]) on any window of the app, bounded by [KEYBOARD_MS]. */
    private fun keyboard(): String? {
        if (process.activity == null) return null.also { motion = null }
        // Every window of the app, not only the activity's: an open dialog's window takes the
        // keyboard over, and a back while the keyboard hides there goes to the keyboard
        // (selftest-controls, step 81 on CI: the dialog stayed open). Each window counts fully,
        // also one behind the dialog that still shows the keyboard it asked away (step 97 on
        // PR 55's first run, with only the window of the input counted fully: the tap missed the
        // option of the dialog that the keyboard's motion was moving).
        val now = main.run { appWindows().firstNotNullOfOrNull { keyboardMotion(it) } }
        if (now == null) {
            motion = null
            return null
        }
        if (now != motion) {
            motion = now
            motionSince = System.nanoTime()
        }
        // A keyboard that does not come within the bound is not waited for any longer.
        return if (System.nanoTime() - motionSince > KEYBOARD_MS * 1_000_000) null else now
    }

    /** The root views of the windows of the app's process, the activity's and its dialogs' (`WindowManagerGlobal.mViews`, hidden API); on the main thread. */
    private fun appWindows(): List<View> {
        val global = WINDOW_MANAGER_GLOBAL.getMethod("getInstance").invoke(null)
        val views = ROOT_VIEWS.get(global) as List<*>
        return views.filterIsInstance<View>()
    }

    /**
     * The on-screen keyboard of [decor]'s window while it moves: asked for and not yet shown, asked
     * away and still shown, or its motion of the insets running. Read from the window's
     * `InsetsController` (its requested types and running animations are hidden API, reachable
     * because the instrumentation runs with `--no-hidden-api-checks`); null when it cannot be read.
     */
    private fun keyboardMotion(decor: View): String? {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.R) return null
        val controller = decor.windowInsetsController ?: return null
        val ime = WindowInsets.Type.ime()
        val requested = try {
            controller.javaClass.getMethod("getRequestedVisibleTypes").invoke(controller) as? Int
        } catch (e: ReflectiveOperationException) {
            null
        } ?: return null
        val running = try {
            val field = controller.javaClass.getDeclaredField("mRunningAnimations").also { it.isAccessible = true }
            (field.get(controller) as? Collection<*>)?.isNotEmpty() == true
        } catch (e: ReflectiveOperationException) {
            false
        }
        val wanted = requested and ime != 0
        val shown = decor.rootWindowInsets?.isVisible(ime) == true
        return when {
            running -> "the on-screen keyboard is moving"
            wanted && !shown -> "the on-screen keyboard is coming"
            !wanted && shown -> "the on-screen keyboard is going"
            else -> null
        }
    }

    override fun fingerDown() {
        val decor = process.activity?.window?.peekDecorView()
        if (decor == null) {
            instrumentation.setInTouchMode(true)
            return
        }
        if (main.run { decor.isInTouchMode }) return
        instrumentation.setInTouchMode(true)
        // The platform tells the app's windows on their main thread: wait for it, briefly.
        val until = System.nanoTime() + TOUCH_MODE_MS * 1_000_000
        while (System.nanoTime() - until < 0 && !main.run { decor.isInTouchMode }) Thread.sleep(POLL_MS)
    }

    /** The milliseconds of each timed part of the scenario, summed by name (change `emulator-overhead`). */
    val partsMs = LinkedHashMap<String, Long>()

    /** Runs [block] and adds its milliseconds to [name]'s sum in [partsMs]. */
    fun <T> part(name: String, block: () -> T): T {
        val started = System.nanoTime()
        try {
            return block()
        } finally {
            partsMs.merge(name, (System.nanoTime() - started) / 1_000_000, Long::plus)
        }
    }

    override fun finish() {
        val undo = listOf<Pair<String, () -> Unit>>(
            // The rotation first, while the app may still be in front (round 11, EmuWindow.leaving).
            "window.leaving" to { window.leaving() },
            "process" to { process.end() },
            "jobs" to { jobs.finish() },
            "files" to { files.finish() },
            "compass" to { compass.finish() },
            "positions" to { positions.finish() },
            "opened" to { opened.finish() },
            "window" to { window.finish() }
        )
        var first: Throwable? = null
        for ((name, step) in undo) {
            try {
                part("finish.$name", step)
            } catch (e: Throwable) {
                if (first == null) first = e else first.addSuppressed(e)
            }
        }
        zoneBefore?.let { TimeZone.setDefault(it) }
        world = null
        first?.let { throw it }
    }

    /**
     * Runs [block], a call that waits for the platform (an activity's lifecycle), on a thread of
     * its own and waits for it at most [limitMs]. When the app's code throws on the main thread
     * meanwhile, the platform's wait would never end: the app has ended (STEPS.md 4.7), and this
     * throws [AppEnded] with the app's exception at once. A call that fails or does not end in time
     * fails the step and names [what].
     */
    fun <T> watch(what: String, limitMs: Long = WATCH_MS, block: () -> T): T {
        val crashesBefore = MainRescue.count()
        val result = CompletableFuture<T>()
        Thread({
            try {
                result.complete(block())
            } catch (e: Throwable) {
                result.completeExceptionally(e)
            }
        }, "EmuDevice: $what").apply { isDaemon = true }.start()
        val deadline = System.nanoTime() + limitMs * 1_000_000
        while (true) {
            MainRescue.since(crashesBefore)?.let { throw AppEnded("main", it) }
            try {
                return result.get(POLL_MS, TimeUnit.MILLISECONDS)
            } catch (e: TimeoutException) {
                if (System.nanoTime() - deadline > 0) throw StepFailed("$what did not end within ${limitMs / 1000} s of real time")
            } catch (e: ExecutionException) {
                val cause = e.cause ?: e
                MainRescue.since(crashesBefore)?.let { throw AppEnded("main", it) }
                if (cause is AppEnded || cause is StepFailed) throw cause
                throw StepFailed("$what failed: $cause")
            }
        }
    }

    companion object {
        /** The longest wait for a lifecycle move: ActivityScenario's own is 45 s. */
        const val WATCH_MS = 60_000L

        private const val POLL_MS = 20L

        /** How long the keyboard's motion is waited for at most (round 4: it took up to 1.5 s). */
        private const val KEYBOARD_MS = 4_000L

        private val WINDOW_MANAGER_GLOBAL = Class.forName("android.view.WindowManagerGlobal")
        private val ROOT_VIEWS = WINDOW_MANAGER_GLOBAL.getDeclaredField("mViews").also { it.isAccessible = true }

        /** How long a finger waits for the app's windows to be told of the touch mode. */
        private const val TOUCH_MODE_MS = 1_000L
    }
}

/**
 * The main thread on the emulator (design D5.3): it runs by itself, and the harness posts to it.
 * T, the toolkit's clock, is Compose's test clock as on the JVM; the platform's own clock is real
 * time, so [pass] does nothing.
 */
class EmuMainThread : Device.MainThread {
    private val looper: Looper = Looper.getMainLooper()
    private val handler = Handler(looper)

    override fun <T> run(block: () -> T): T {
        if (Looper.myLooper() == looper) return block()
        val result = CompletableFuture<T>()
        handler.post {
            try {
                result.complete(block())
            } catch (e: Throwable) {
                result.completeExceptionally(e)
            }
        }
        try {
            return result.get(RUN_MS, TimeUnit.MILLISECONDS)
        } catch (e: ExecutionException) {
            throw e.cause ?: e
        } catch (e: TimeoutException) {
            throw StepFailed(
                "the main thread did not run the harness's call within ${RUN_MS / 1000} s of real time: the app blocks it (as for an ANR)"
            )
        }
    }

    /** Waits, at most [DRAIN_MS], until the main looper holds no message that is due; the wait for idle calls it again. */
    override fun drain() {
        if (Looper.myLooper() == looper) return
        val until = System.nanoTime() + DRAIN_MS * 1_000_000
        while (!idle() && System.nanoTime() - until < 0) Thread.sleep(1)
    }

    override fun idle(): Boolean = looper.queue.isIdle

    override fun pass(ms: Long) = Unit

    companion object {
        /** The longest a call on the main thread may wait (the longest step limit, STEPS.md 5.5). */
        const val RUN_MS = 300_000L

        const val DRAIN_MS = 2_000L
    }
}

/**
 * Keeps the main thread's loop running after an exception of the app's code (see [EmuDevice]): a
 * message posted once per process runs the looper inside a `try`, and runs it again after each
 * exception. The exception goes to the thread's default handler, which during a scenario is the
 * scenario run's (it fails the step as the app's end) and otherwise the runner's (the process
 * ends, as without the rescue). A platform's wrapper (`RuntimeException("Unable to start activity
 * …")`) is unwrapped, so that the failure names the app's own exception.
 */
object MainRescue {
    private val installed = AtomicBoolean(false)
    private val crashes = AtomicLong(0)

    @Volatile private var last: Throwable? = null

    /** Posts the rescuing loop, once per process. */
    fun install() {
        if (!installed.compareAndSet(false, true)) return
        Handler(Looper.getMainLooper()).post {
            while (true) {
                try {
                    Looper.loop()
                    return@post
                } catch (e: Throwable) {
                    caught(unwrap(e))
                }
            }
        }
    }

    /** How many exceptions the main thread has thrown so far. */
    fun count(): Long = crashes.get()

    /** The last exception, when the main thread has thrown one since the count [before]. */
    fun since(before: Long): Throwable? = if (crashes.get() > before) last else null

    private fun caught(e: Throwable) {
        last = e
        crashes.incrementAndGet()
        val thread = Looper.getMainLooper().thread
        Thread.getDefaultUncaughtExceptionHandler()?.uncaughtException(thread, e)
    }

    /** The app's exception inside the platform's `RuntimeException("Unable to … activity …", cause)`. */
    fun unwrap(e: Throwable): Throwable {
        var t = e
        while (t.javaClass == RuntimeException::class.java && t.message?.startsWith("Unable to ") == true && t.cause != null) t = t.cause!!
        return t
    }
}
