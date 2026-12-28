package com.sunshine.app

import android.os.SystemClock
import android.view.View
import android.view.ViewGroup
import android.view.inspector.WindowInspector
import android.widget.DatePicker
import androidx.test.platform.app.InstrumentationRegistry
import com.sunshine.app.Phone.Companion.report
import org.junit.Test
import org.junit.runner.RunWith
import org.junit.runners.Parameterized

/** A trial, to be removed: how often the first tap after a start is lost, in the old and in the new way. */
@RunWith(Parameterized::class)
class TapTrial(private val way: String, private val round: Int) : PhoneTest() {
    companion object {
        @JvmStatic
        @Parameterized.Parameters(name = "{0}{1}")
        fun rounds() = (0 until 24).flatMap { listOf(arrayOf<Any>("old", it), arrayOf<Any>("new", it)) }
    }

    private fun has(view: View): Boolean = view is DatePicker || view is ViewGroup && (0 until view.childCount).any { has(view.getChildAt(it)) }

    @Test
    fun tap() {
        keep("state", """{"view":{"lat":46.6863,"lon":7.8632,"zoom":13}}""")
        launch("46.6863° N, 7.8632° E")
        phone.page(
            "{ window.heard = []; for (const n of ['touchstart', 'touchend', 'touchcancel', 'pointercancel', 'click', 'contextmenu']) " +
                "addEventListener(n, (e) => heard.push(n + ' ' + Math.round(e.timeStamp) + ' heard ' + Math.round(performance.now()) + ' ' + (e.target.dataset?.opens ?? e.target.className)), true) }",
        )
        sunIsThere()
        val start = SystemClock.uptimeMillis()
        val pageStart = (phone.page("performance.now()") as Number).toLong()
        if (way == "new") {
            phone.tapOn("[data-opens=date]")
        } else {
            fun middle(from: String, to: String) =
                (phone.page("{ const box = document.querySelector('[data-opens=date]').getClientRects()[0]; (box.$from + box.$to) / 2 }") as Number).toDouble()
            val (x, y) = middle("left", "right") to middle("top", "bottom")
            phone.fingers({ x to y }, ms = 0)
        }
        val end = SystemClock.uptimeMillis()
        var isOpen = false
        while (!isOpen && SystemClock.uptimeMillis() < end + 4000) {
            Thread.sleep(100)
            InstrumentationRegistry.getInstrumentation().runOnMainSync { isOpen = WindowInspector.getGlobalWindowViews().any(::has) }
        }
        report("TRIAL $way $round ${if (isOpen) "opened" else "LOST"} tapped for ${end - start} ms from page time $pageStart: ${phone.page("heard.join(', ')")}")
    }
}
