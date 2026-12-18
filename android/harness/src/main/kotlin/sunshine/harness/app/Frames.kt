package sunshine.harness.app

import android.app.Activity
import android.app.Application
import android.graphics.Bitmap
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import androidx.compose.ui.geometry.Offset
import java.lang.ref.WeakReference
import sunshine.app.AppGraph
import sunshine.app.state.Page
import sunshine.harness.device.Device
import sunshine.harness.run.CompiledStep
import sunshine.harness.run.ScenarioRun
import sunshine.harness.ui.MapRead
import sunshine.harness.world.RequestChecks

/**
 * What the map's steps read beyond the hook's own records (package 13; STEPS.md 4.6 items 9 and
 * 11, design D6.2): the additions to [HarnessHook] that tie its frames and computations to the
 * scenario's launches, steps and pages. The scenario's run tells it each step's start and end;
 * it watches the app's activities from the run's start to its end.
 *
 * - **Starts of the activity** ([starts]): each creation of an activity of the app, with the
 *   hook's counts of frames and computations at that moment. A creation without saved state is a
 *   launch (STEPS.md 51: the app was not running, or the platform held no saved state of it;
 *   steps 238 and 242). A creation in a new process (the app's object graph replaced or dropped
 *   since the last one) starts a new process; step 242 counts "within each launch" from either.
 * - **Steps** ([steps]): at each step's start and end, the page that the app's `Router` shows
 *   (read without building the graph) and the hook's count of frames at the start: the return of
 *   step 238 is the last step that started on a page and ended on the map screen.
 * - **Step 235's reference**: in a scenario that uses step 235, a shot and the position dot's
 *   centre at the end of every step 27.
 * - **Step 239's frames** ([verdicts]): in a scenario that uses step 239, after each frame that
 *   the map reports the run takes a shot and classes its counted pixels (STEPS.md 6.12); the shot
 *   is taken by the main thread's next message, at the front of its queue, after the frame's whole
 *   drawing and before the next frame, which waits for it ([Device.Screen.frameShot]). On the JVM
 *   it is composed from the windows; on the emulator it is a copy of the app's window (`PixelCopy`
 *   on the render thread, which runs the copy after the frame that it is drawing), and the tree is
 *   read from the activity's views ([sunshine.harness.ui.Tree]). A frame that the shot itself
 *   draws (the JVM composes it from the views) is not judged again. Scenarios without step 239
 *   take no shot per frame.
 */
class Frames(private val run: ScenarioRun) {
    /** One creation of an activity of the app. */
    data class Start(
        /** No saved state: a launch (STEPS.md 51). */
        val launch: Boolean,
        /** The first creation in a new process (the app's graph replaced or dropped since the last creation). */
        val newProcess: Boolean,
        /** The hook's number of frames, and of computation events, before the activity's first frame. */
        val frameIndex: Int,
        val computationIndex: Int,
        /** S at the creation. */
        val atMs: Long
    )

    /** One step as the run saw it. */
    class StepMark(val index: Int, val number: Int, val frameIndex: Int, val pageAtStart: Page?) {
        /** The page at the step's end; null while it runs, or when the app had no graph. */
        var pageAtEnd: Page? = null
            internal set
    }

    /** Step 239's verdict on one frame: the counted pixels and the first one of no overlay class, or why the frame could not be read. */
    data class Verdict(val frame: HarnessHook.Frame, val counted: Int, val failure: String?)

    /** Step 235's reference at the end of a step 27: the shot and the dot's centre in px, or why there is none. */
    class Reference(val stepIndex: Int, val shot: Bitmap?, val dotCentrePx: Offset?, val why: String?)

    private val hook: HarnessHook get() = run.world.hook
    private val lock = Any()
    private val startList = ArrayList<Start>()
    private val stepList = ArrayList<StepMark>()
    private val verdictList = ArrayList<Verdict>()
    private val pending = ArrayList<HarnessHook.Frame>()
    private val closers = ArrayList<() -> Unit>()
    private var lastGraph: WeakReference<AppGraph>? = null
    private var app: Application? = null
    private var shooting = false
    private var closed = false

    /** The last reference of step 235, if a step 27 has ended in this scenario. */
    @Volatile var reference: Reference? = null
        private set

    val starts: List<Start> get() = synchronized(lock) { startList.toList() }
    val steps: List<StepMark> get() = synchronized(lock) { stepList.toList() }
    val verdicts: List<Verdict> get() = synchronized(lock) { verdictList.toList() }

    /** Whether the run takes a shot after each frame (only for step 239, D6.2). */
    val shotsPerFrame: Boolean = run.scenario.steps.any { it.number == 239 }
    private val referenceAt27: Boolean = run.scenario.steps.any { it.number == 235 }

    private val callbacks =
        object : Application.ActivityLifecycleCallbacks {
            override fun onActivityPreCreated(activity: Activity, savedInstanceState: Bundle?) {
                created(savedInstanceState == null)
            }

            override fun onActivityCreated(activity: Activity, savedInstanceState: Bundle?) {}

            override fun onActivityStarted(activity: Activity) {}

            override fun onActivityResumed(activity: Activity) {}

            override fun onActivityPaused(activity: Activity) {}

            override fun onActivityStopped(activity: Activity) {}

            override fun onActivitySaveInstanceState(activity: Activity, outState: Bundle) {}

            override fun onActivityDestroyed(activity: Activity) {}
        }

    /** The run starts, before the app's first launch. */
    fun start() {
        val application = run.device.process.app
        app = application
        application.registerActivityLifecycleCallbacks(callbacks)
        if (shotsPerFrame) hook.onFrame { frame -> framed(frame) }
    }

    /** Step [step] starts. */
    fun stepStarted(step: CompiledStep) {
        sampleGraph()
        synchronized(lock) { stepList.add(StepMark(step.index, step.number, hook.frames.size, page())) }
    }

    /** Step [step] has ended, its settle second included. */
    fun stepEnded(step: CompiledStep) {
        sampleGraph()
        val page = page()
        synchronized(lock) { stepList.lastOrNull()?.takeIf { it.index == step.index }?.pageAtEnd = page }
        if (step.number == 27 && referenceAt27) reference = takeReference(step.index)
    }

    /** Runs [action] when the run ends (the timing steps drop the graph that they built). */
    fun atClose(action: () -> Unit) {
        synchronized(lock) { closers.add(action) }
    }

    /** The run ends: the watch of the activities ends, and what was registered with [atClose] runs. */
    fun close() {
        closed = true
        app?.unregisterActivityLifecycleCallbacks(callbacks)
        val actions = synchronized(lock) { closers.toList().also { closers.clear() } }
        var first: Throwable? = null
        for (action in actions) {
            try {
                action()
            } catch (e: Throwable) {
                if (first == null) first = e
            }
        }
        first?.let { throw it }
    }

    /** The last launch (STEPS.md 51), or null before the first. */
    fun lastLaunch(): Start? = starts.lastOrNull { it.launch }

    /**
     * The last return of the map screen from a page (step 238): the last step that started with a
     * page shown and ended with the map screen; its start is the start of the return.
     */
    fun lastReturn(): StepMark? = steps.lastOrNull { it.pageAtStart != null && it.pageAtStart != Page.MAP && it.pageAtEnd == Page.MAP }

    /** The hook's computation events cut where each launch, or each new process, begins (step 242: "within each launch"). */
    fun computationSegments(): List<List<HarnessHook.ComputationEvent>> {
        val events = hook.computations
        val cuts = starts.filter { it.launch || it.newProcess }.map { it.computationIndex }.filter { it in 1 until events.size }.distinct()
        val bounds = listOf(0) + cuts + events.size
        return bounds.zipWithNext().map { (a, b) -> events.subList(a, b) }.filter { it.isNotEmpty() }
    }

    // --- the activities ----------------------------------------------------------------------------

    private fun created(launch: Boolean) {
        val graph = graphNow()
        val previous = lastGraph?.get()
        val newProcess = previous == null || graph !== previous
        if (graph != null) lastGraph = WeakReference(graph)
        val start = Start(launch, newProcess, hook.frames.size, hook.computations.size, run.world.clock.s.nowMs())
        synchronized(lock) { startList.add(start) }
    }

    private fun sampleGraph() {
        graphNow()?.let { lastGraph = WeakReference(it) }
    }

    /** The app's graph as built, without building one (`RequestChecks.GRAPH_FIELD`). */
    private fun graphNow(): AppGraph? = try {
        RequestChecks.GRAPH_FIELD?.get(run.device.process.app) as? AppGraph
    } catch (e: ReflectiveOperationException) {
        null
    }

    /** The page that the app's router shows, or null when the app has no graph. */
    private fun page(): Page? = graphNow()?.let { g -> run.device.main.run { g.router.page.value } }

    // --- step 235 ----------------------------------------------------------------------------------

    private fun takeReference(stepIndex: Int): Reference = try {
        val read = MapRead(run)
        val centre = read.dotCentreOrNull()
        if (centre == null) {
            Reference(stepIndex, null, null, "`#position-dot` was not shown at the end of step $stepIndex")
        } else {
            Reference(stepIndex, run.device.screen.shot(), centre, null)
        }
    } catch (e: Throwable) {
        Reference(stepIndex, null, null, "the screen could not be read at the end of step $stepIndex: $e")
    }

    // --- step 239 ----------------------------------------------------------------------------------

    private fun framed(frame: HarnessHook.Frame) {
        if (shooting || closed) return
        val post = synchronized(lock) {
            pending.add(frame)
            pending.size == 1
        }
        if (post) Handler(Looper.getMainLooper()).postAtFrontOfQueue { judge() }
    }

    private fun judge() {
        val frames = synchronized(lock) { pending.toList().also { pending.clear() } }
        if (frames.isEmpty() || closed) return
        shooting = true
        val verdict =
            try {
                MapRead(run).judgeFrame()
            } catch (e: Throwable) {
                MapRead.FrameJudgement(0, "the frame could not be read: $e")
            } finally {
                shooting = false
            }
        synchronized(lock) { frames.forEach { verdictList.add(Verdict(it, verdict.counted, verdict.failure)) } }
    }
}
