package com.sunshine.app

import android.view.accessibility.AccessibilityNodeInfo
import androidx.core.view.accessibility.AccessibilityNodeInfoCompat
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import com.sunshine.app.Phone.Companion.waitUntil
import org.junit.Test
import org.junit.runner.RunWith

/** TEMPORARY, for one trial run: how often is a control missing for a screen reader, and what brings it back? */
@RunWith(AndroidJUnit4::class)
class TreeTest : PhoneTest() {
    private val automation = InstrumentationRegistry.getInstrumentation().uiAutomation

    private fun say(line: String) = android.util.Log.i("TREE", line)

    private fun says(node: AccessibilityNodeInfo) = AccessibilityNodeInfoCompat.wrap(node)
        .run { listOfNotNull(supplementalDescription, text, contentDescription, hintText, stateDescription) }.filter { it.isNotEmpty() }

    private fun lines(node: AccessibilityNodeInfo?, depth: Int, to: MutableList<String>) {
        val space = " ".repeat(depth)
        if (node == null) { to += "${space}NULL"; return }
        if (!node.refresh()) { to += "${space}GONE ${node.className} ${says(node)}"; return }
        to += "$space${node.className.toString().substringAfterLast('.')} ${says(node)}${if (node.isVisibleToUser) "" else " hidden"} #${node.childCount}"
        for (i in 0 until node.childCount) lines(node.getChild(i), depth + 1, to)
    }

    private fun tree() = mutableListOf<String>().also { lines(automation.rootInActiveWindow, 0, it) }

    /** Lets a screen reader's focus go over all containers without children: the web view then forgets what it had stored of them. */
    private fun touchEmpty(node: AccessibilityNodeInfo?) {
        if (node == null || !node.refresh()) return
        if (node.childCount == 0 && node.className == "android.view.View") {
            say("  focus on an empty one: ${node.performAction(AccessibilityNodeInfo.ACTION_ACCESSIBILITY_FOCUS)}")
        }
        for (i in 0 until node.childCount) touchEmpty(node.getChild(i))
    }

    private fun check(what: String, isThere: (List<String>) -> Boolean): Boolean {
        val first = tree()
        if (isThere(first)) return true
        say("MISSING $what early=$early")
        first.forEach { say("  $it") }
        fun after(how: String) { Thread.sleep(1500); val now = tree(); say("  after $how: there ${isThere(now)}, lines ${now.size}") }
        after("1.5 s")
        Thread.sleep(5000); after("5 s more")
        touchEmpty(automation.rootInActiveWindow); after("focus (forgets the stored control)")
        phone.page("document.querySelector('.page:not([inert]) h1').append('.')"); after("another title (forgets who has no children)")
        touchEmpty(automation.rootInActiveWindow); after("focus again")
        phone.page("document.querySelectorAll('.page:not([inert]) .bar, .page:not([inert]) .action').forEach((one) => { one.style.display = 'none'; one.offsetWidth; one.style.display = ''; })")
        after("hiding and showing")
        tree().forEach { say("  end $it") }
        return false
    }

    private fun front(title: String) {
        waitUntil(title, 20) { phone.page("(document.querySelector('dialog h2') ?? document.querySelector('.page:not([inert]) h1'))?.textContent ?? 'Map'") == title }
        phone.rest()
    }

    private fun tap(selector: String) {
        phone.page("document.querySelector('$selector').scrollIntoView({ block: 'center' })")
        phone.tapOn(selector)
    }

    /** A screen reader that runs from the start asks for the page before anything is opened. */
    private val early = InstrumentationRegistry.getArguments().getString("early") == "true"

    private fun start(how: () -> Unit) {
        how()
        if (early) tree()
    }

    @Test
    fun sliders() {
        keepSettings("shadeResolution" to "Custom")
        start { launch() }
        phone.tapOn(".open-settings")
        front("Settings")
        tap("[data-opens=customResolution]")
        front("Custom resolution")
        val two = { lines: List<String> -> lines.count { "SeekBar" in it } == 2 }
        val good = check("sliders", two)
        phone.page("{ const one = document.querySelector('.page:not([inert]) input[type=range]'); one.value = 2; one.dispatchEvent(new Event('input', { bubbles: true })); }")
        Thread.sleep(300)
        val still = check("sliders after a move", two)
        say("ROUND sliders early=$early $good $still")
    }

    @Test
    fun button() {
        start { launch() }
        phone.tapOn(".open-settings")
        front("Settings")
        tap("[data-opens=reuseSearches]")
        front("Reuse searches for")
        phone.tapOn("dialog .row:nth-child(1)")
        front("Settings")
        say("ROUND button early=$early ${check("button") { lines -> lines.any { "Clear saved places" in it } }}")
    }
}
