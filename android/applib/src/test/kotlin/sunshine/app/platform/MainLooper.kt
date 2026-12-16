package sunshine.app.platform

import android.os.Looper
import org.robolectric.Shadows.shadowOf

/** Runs the main looper's due messages until [condition] holds, waiting for pool threads in real time. */
fun runMainUntil(timeoutMs: Long = 10_000, condition: () -> Boolean) {
    val deadline = System.nanoTime() + timeoutMs * 1_000_000
    while (true) {
        shadowOf(Looper.getMainLooper()).idle()
        if (condition()) return
        check(System.nanoTime() < deadline) { "the condition did not hold within $timeoutMs ms" }
        Thread.sleep(1)
    }
}

/** Runs the main looper for [ms] of real time, so that work that should not happen has had its chance. */
fun runMainFor(ms: Long) {
    val deadline = System.nanoTime() + ms * 1_000_000
    while (System.nanoTime() < deadline) {
        shadowOf(Looper.getMainLooper()).idle()
        Thread.sleep(1)
    }
}
