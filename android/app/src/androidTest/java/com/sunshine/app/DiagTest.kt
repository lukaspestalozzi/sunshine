package com.sunshine.app

import android.os.SystemClock
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.webkit.WebViewCompat
import com.sunshine.app.Phone.Companion.waitUntil
import org.junit.Test
import org.junit.runner.RunWith

/** TEMPORARY: is the card open when the test looks for it after the page alone has ended, and does it open at all? */
@RunWith(AndroidJUnit4::class)
class DiagTest : PhoneTest() {
    private fun count(what: String, isNew: (String) -> Boolean) {
        launchMap()
        phone.fingers({ 250 - 100 * it to phone.height * 0.6 })
        phone.tapOn(".information")
        phone.rest()
        val view = phone.coordinates
        val seen = mutableListOf<String>()
        repeat(25) {
            phone.page("window.before = 'the same page'")
            val start = SystemClock.uptimeMillis()
            scenario.onActivity { WebViewCompat.getWebViewRenderProcess(it.web!!)!!.terminate() }
            waitUntil("a new page") { isNew(view) }
            val state = "[document.querySelector('.card') !== null, document.querySelector('.pill')?.textContent, location.href].join()"
            val first = phone.page(state)
            if (first.toString().startsWith("true")) {
                seen += "open"
            } else {
                val opened = runCatching { waitUntil("the card", 15) { phone.page(state).toString().startsWith("true") } }.isSuccess
                seen += "$first, ${if (opened) "open" else "NEVER open"} after ${SystemClock.uptimeMillis() - start} ms"
            }
            Thread.sleep(500)
        }
        Phone.report("DIAG $what ${seen.groupingBy { it }.eachCount()}")
    }

    @Test
    fun twoLooks() = count("two looks") { phone.coordinates == it && phone.page("window.before") == null }

    @Test
    fun oneLook() =
        count("one look") { phone.page("window.before === undefined ? document.querySelector('.pill')?.textContent : null") == it }
}
