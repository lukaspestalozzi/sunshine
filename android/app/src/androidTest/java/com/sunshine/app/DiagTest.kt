package com.sunshine.app

import android.view.accessibility.AccessibilityNodeInfo
import androidx.test.core.app.ActivityScenario
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import com.sunshine.app.Phone.Companion.report
import com.sunshine.app.Phone.Companion.shell
import com.sunshine.app.Phone.Companion.waitUntil
import org.junit.Test
import org.junit.runner.RunWith

/** TEMPORARY */
@RunWith(AndroidJUnit4::class)
class DiagTest {
    private val automation = InstrumentationRegistry.getInstrumentation().uiAutomation

    private fun text(node: AccessibilityNodeInfo?): String {
        if (node == null) return "-"
        return "[${node.className.toString().substringAfterLast('.')} '${node.text ?: node.contentDescription}' ${node.childCount}: " +
            (0 until node.childCount).joinToString("") { text(node.getChild(it)) } + "]"
    }

    private fun <T> open(then: (Phone) -> T): T =
        ActivityScenario.launch(MainActivity::class.java).use {
            val phone = Phone(it)
            waitUntil("the Alps overview") { phone.coordinates.isNotEmpty() }
            then(phone)
        }

    private fun missing(phone: Phone, ms: Long): Boolean {
        val end = System.currentTimeMillis() + ms
        do {
            if (phone.find(automation.rootInActiveWindow, "Zoom in") != null) return false
            Thread.sleep(100)
        } while (System.currentTimeMillis() < end)
        return true
    }

    private fun starts(name: String, rounds: Int, wait: Long) {
        var bad = 0
        repeat(rounds) { round ->
            open { phone ->
                Thread.sleep(wait)
                if (!missing(phone, 2000)) return@open
                bad++
                report("DIAG $name $round missing: ${text(automation.rootInActiveWindow)}")
                val repairs = listOf(
                    "wait" to { Thread.sleep(5000) },
                    "hide and show the texts" to {
                        phone.page("{ const e = document.querySelector('.top'); e.style.display = 'none'; setTimeout(() => { e.style.display = ''; }, 200); 1 }")
                        Thread.sleep(500)
                    },
                    "new texts" to {
                        phone.page("{ const e = document.querySelector('.top'); e.replaceWith(e.cloneNode(true)); 1 }")
                        Thread.sleep(500)
                    },
                    "home and back" to {
                        shell("input keyevent KEYCODE_HOME")
                        Thread.sleep(2000)
                        shell("am start -n com.sunshine.app/.MainActivity --activity-single-top")
                        Thread.sleep(2000)
                    },
                )
                for ((what, repair) in repairs) {
                    repair()
                    if (!missing(phone, 2000)) return@open report("DIAG $name $round back after: $what")
                }
                report("DIAG $name $round stays away")
            }
        }
        report("DIAG $name: $bad of $rounds starts without the control")
    }

    @Test
    fun a() = starts("asked at once", 40, 0)

    @Test
    fun b() = starts("asked after 3 s", 40, 3000)
}
