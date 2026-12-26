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

    @Test
    fun a_rotation() {
        automation.setRotation(UiAutomation.ROTATION_FREEZE_0)
        open { report("DIAG 0 start ${it.width}") }
        open {
            automation.setRotation(UiAutomation.ROTATION_FREEZE_90)
            waitUntil("side") { it.width > it.height }
            automation.setRotation(UiAutomation.ROTATION_FREEZE_0)
            waitUntil("upright") { it.width < it.height }
        }
        open { report("DIAG 1 turned back before it closed: ${it.width}") }
        open {
            automation.setRotation(UiAutomation.ROTATION_FREEZE_90)
            waitUntil("side") { it.width > it.height }
        }
        automation.setRotation(UiAutomation.ROTATION_FREEZE_0)
        open {
            report("DIAG 2 turned back after it closed: ${it.width}")
            Thread.sleep(4000)
            report("DIAG 2 later: ${it.width} ${shell("settings get system user_rotation").trim()}")
            automation.setRotation(UiAutomation.ROTATION_FREEZE_0)
            Thread.sleep(3000)
            report("DIAG 2 turned again: ${it.width}")
        }
        open { report("DIAG 3 next: ${it.width}") }
    }

    @Test
    fun b_tree() {
        var bad = 0
        repeat(60) { round ->
            open { phone ->
                Thread.sleep(round % 5 * 300L)
                fun found(ms: Long): Boolean {
                    val end = System.currentTimeMillis() + ms
                    do {
                        if (phone.find(automation.rootInActiveWindow, "Zoom in") != null) return true
                        Thread.sleep(100)
                    } while (System.currentTimeMillis() < end)
                    return false
                }
                if (found(3000)) return@open
                bad++
                report("DIAG $round missing: ${text(automation.rootInActiveWindow)}")
                report("DIAG $round page: ${phone.page("document.body.innerText")} ${phone.page("document.querySelectorAll('button').length")}")
                if (found(8000)) return@open report("DIAG $round found after a wait")
                phone.page("document.querySelector('.pause').click()")
                if (found(2000)) return@open report("DIAG $round found after a new number")
                phone.page("document.body.append(Object.assign(document.createElement('p'), { textContent: 'new' }))")
                if (found(2000)) return@open report("DIAG $round found after a new element")
                automation.rootInActiveWindow?.performAction(AccessibilityNodeInfo.ACTION_ACCESSIBILITY_FOCUS)
                if (found(2000)) return@open report("DIAG $round found after a focus")
                phone.tap(200.0, 500.0)
                if (found(3000)) return@open report("DIAG $round found after a tap")
                report("DIAG $round never found: ${text(automation.rootInActiveWindow)}")
            }
        }
        report("DIAG $bad of 60 starts without the control")
    }
}
