package sunshine.agent

import android.os.Handler
import android.os.Looper
import androidx.compose.runtime.Recomposer
import androidx.compose.ui.InternalComposeUiApi
import androidx.compose.ui.platform.ViewRootForTest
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

/**
 * T in the agent build (change emulator-driver, design D3, D5): one recomposer for every window of
 * the app, on a frame clock that moves only when the driver moves it, as Compose's test
 * environment does in an instrumentation. Every move runs on the main thread.
 */
@OptIn(ExperimentalTestApi::class, ExperimentalCoroutinesApi::class, InternalComposeUiApi::class)
object TestClock {
    private val dispatcher = UnconfinedTestDispatcher()
    private val scheduler = dispatcher.scheduler
    private val frameClock = TestMonotonicFrameClock(
        TestScope(dispatcher),
        onPerformTraversals = { Roots.compose().forEach { it.measureAndLayoutForTest() } }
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
    val nowMs: Long get() = scheduler.currentTime

    /** Moves T by [ms] on the main thread and runs what became due, frames among it. */
    fun advance(ms: Long) = onMain {
        scheduler.advanceTimeBy(ms)
        scheduler.runCurrent()
        Roots.compose().forEach { it.measureAndLayoutForTest() }
    }

    /** True while the recomposer has work. */
    val pending: Boolean get() = recomposer.hasPendingWork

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

/** The app's windows that Compose draws, as the agent finds them. */
object Roots {
    /** Every Compose root of the app's windows (the activity's and its dialogs'). */
    fun compose(): List<ViewRootForTest> = Windows.views().flatMap { find(it) }

    private fun find(view: android.view.View): List<ViewRootForTest> {
        if (view is ViewRootForTest) return listOf(view)
        if (view !is android.view.ViewGroup) return emptyList()
        return (0 until view.childCount).flatMap { find(view.getChildAt(it)) }
    }
}

/** The root views of the process's windows (WindowManagerGlobal, hidden API). */
object Windows {
    @Suppress("UNCHECKED_CAST")
    fun views(): List<android.view.View> {
        val global = Class.forName("android.view.WindowManagerGlobal")
        val instance = global.getMethod("getInstance").invoke(null)
        val field = global.getDeclaredField("mViews").also { it.isAccessible = true }
        return (field.get(instance) as List<android.view.View>).toList()
    }
}
