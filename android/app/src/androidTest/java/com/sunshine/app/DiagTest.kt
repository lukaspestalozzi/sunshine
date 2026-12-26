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

    private fun starts(variant: String) {
        open { it.page("document.cookie = 'diag=$variant'; 1") }
        var bad = 0
        repeat(40) { round ->
            open { phone ->
                Thread.sleep(1000)
                if (!missing(phone, 1500)) return@open
                bad++
                if (bad < 4) report("DIAG '$variant' $round missing: ${text(automation.rootInActiveWindow)}")
            }
        }
        report("DIAG '$variant': $bad of 40 starts without the control")
    }

    @Test
    fun a() = starts("")

    @Test
    fun b() = starts("load")

    @Test
    fun c() = starts("100")

    @Test
    fun d() = starts("500")

    @Test
    fun e() = starts("")

    @Test
    fun f() = starts("load")
}
