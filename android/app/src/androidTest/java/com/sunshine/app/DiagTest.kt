package com.sunshine.app

import android.app.UiAutomation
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

    private fun size(node: AccessibilityNodeInfo?): Int =
        if (node == null) 0 else 1 + (0 until node.childCount).sumOf { size(node.getChild(it)) }

    private fun <T> open(then: (Phone) -> T): T =
        ActivityScenario.launch(MainActivity::class.java).use {
            val phone = Phone(it)
            waitUntil("the Alps overview") { phone.coordinates.isNotEmpty() }
            then(phone)
        }

    private fun turned() = shell("settings get system user_rotation").trim() + " " + shell("settings get system accelerometer_rotation").trim() + " " +
        shell("dumpsys window displays").lines().filter { "otation=" in it || "otationMode" in it }.joinToString("|") { it.trim().take(200) }

    @Test
    fun rotation() {
        shell("settings put system accelerometer_rotation 0")
        shell("settings put system user_rotation 0")
        open { report("DIAG first ${it.width} ${turned()}") }
        open {
            shell("settings put system user_rotation 1")
            waitUntil("side") { it.width > it.height }
            report("DIAG side ${turned()}")
        }
        shell("settings put system user_rotation 0")
        report("DIAG back ${turned()}")
        open { report("DIAG next ${it.width} ${turned()}") }
        automation.setRotation(UiAutomation.ROTATION_FREEZE_90)
        open { report("DIAG frozen 90: ${it.width}") }
        automation.setRotation(UiAutomation.ROTATION_FREEZE_0)
        open { report("DIAG frozen 0: ${it.width} ${turned()}") }
    }

    @Test
    fun tree() {
        automation.setRotation(UiAutomation.ROTATION_FREEZE_0)
        repeat(30) { round ->
            open { phone ->
                Thread.sleep(round % 5 * 300L)
                val start = System.currentTimeMillis()
                while (phone.find(automation.rootInActiveWindow, "Zoom in") == null && System.currentTimeMillis() - start < 6000) Thread.sleep(100)
                val found = phone.find(automation.rootInActiveWindow, "Zoom in") != null
                val time = System.currentTimeMillis() - start
                val before = size(automation.rootInActiveWindow)
                automation.serviceInfo = automation.serviceInfo
                val after = size(automation.rootInActiveWindow)
                report("DIAG tree $round found $found after $time ms, nodes $before, without the store $after ${phone.find(automation.rootInActiveWindow, "Zoom in") != null}")
            }
        }
    }
}
