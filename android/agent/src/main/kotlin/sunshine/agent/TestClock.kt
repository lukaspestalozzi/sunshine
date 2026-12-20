package sunshine.agent

import android.os.Handler
import android.os.Looper
import androidx.compose.runtime.Recomposer
import androidx.compose.ui.InternalComposeUiApi
import androidx.compose.ui.platform.WindowRecomposerPolicy
import androidx.compose.ui.test.ExperimentalTestApi
import androidx.compose.ui.test.TestMonotonicFrameClock
import java.util.concurrent.atomic.AtomicInteger
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.Job
import kotlinx.coroutines.launch
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.UnconfinedTestDispatcher
import sunshine.harness.run.Advance
import sunshine.harness.side.local.UiClock
import sunshine.harness.side.local.ViewRoots

/**
 * T in the agent build (change emulator-driver, design D3, D5): one recomposer for every window of
 * the app, on a frame clock that moves only when the driver moves it, as Compose's test
 * environment does in an instrumentation. Every move runs on the main thread.
 */
@OptIn(ExperimentalTestApi::class, ExperimentalCoroutinesApi::class, InternalComposeUiApi::class)
object TestClock : UiClock {
    private val dispatcher = UnconfinedTestDispatcher()
    private val scheduler = dispatcher.scheduler
    private val frameClock = TestMonotonicFrameClock(
        TestScope(dispatcher),
        onPerformTraversals = { ViewRoots.compose().forEach { it.measureAndLayoutForTest() } }
    )
    private val scope = CoroutineScope(dispatcher + frameClock + Job())
    private val recomposer = Recomposer(scope.coroutineContext)

    /** How many windows took this clock's recomposer. */
    val windows = AtomicInteger()

    /** Installs the clock before any window of the app composes; once, at the process's start. */
    fun install() {
        scope.launch { recomposer.runRecomposeAndApplyChanges() }
        WindowRecomposerPolicy.setFactory {
            windows.incrementAndGet()
            recomposer
        }
    }

    /** T now, in ms. */
    override val nowMs: Long get() = scheduler.currentTime

    /** Moves T by [ms] on the main thread and runs what became due, frames among it. */
    override fun advance(ms: Long) = onMain {
        scheduler.advanceTimeBy(ms)
        scheduler.runCurrent()
        ViewRoots.compose().forEach { it.measureAndLayoutForTest() }
    }

    /** One frame of T, as Compose's test clock's `advanceTimeByFrame` (its frame is 16 ms). */
    override fun frame() = advance(Advance.FRAME_MS)

    override fun runCurrent() = onMain {
        scheduler.runCurrent()
        ViewRoots.compose().forEach { it.measureAndLayoutForTest() }
    }

    /**
     * True while the recomposer has work, a frame is awaited, or a window has a measure or layout
     * pending: what Compose's test rule's own check covers.
     */
    override fun hasPendingWork(): Boolean = onMain {
        recomposer.hasPendingWork || frameClock.hasAwaiters || ViewRoots.compose().any { it.hasPendingMeasureOrLayout }
    }

    fun <T> onMain(block: () -> T): T {
        if (Looper.myLooper() == Looper.getMainLooper()) return block()
        var result: Result<T>? = null
        val done = java.util.concurrent.CountDownLatch(1)
        Handler(Looper.getMainLooper()).post {
            result = runCatching(block)
            done.countDown()
        }
        check(done.await(MAIN_MS, java.util.concurrent.TimeUnit.MILLISECONDS)) { "the main thread did not answer within $MAIN_MS ms" }
        return result!!.getOrThrow()
    }

    private const val MAIN_MS = 10_000L
}
