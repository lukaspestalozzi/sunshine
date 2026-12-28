package com.sunshine.app

import android.app.Activity
import android.app.Instrumentation
import android.content.Intent
import androidx.lifecycle.Lifecycle
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import com.sunshine.app.Phone.Companion.waitUntil
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith

/** The card with the sources on a phone (E01-REQ-21). */
@RunWith(AndroidJUnit4::class)
class InformationTest : PhoneTest() {
    private val card: String?
        get() = phone.page("document.querySelector('.card')?.textContent") as? String

    private fun waitForCard(open: Boolean) = waitUntil("the card is ${if (open) "open" else "closed"}", 10) { (card != null) == open }

    @Test
    fun theLineOpensTheCardAndATapOutsideClosesIt() {
        launchMap()
        phone.startScreenReader()
        phone.tapOn(".information")
        waitForCard(open = true)
        assertEquals(
            "Map data: © OpenStreetMap contributors, SRTM | Map style: © OpenTopoMap (CC-BY-SA)" +
                "Elevation: © Mapterhorn and its sources" + "ShadeUnknown",
            card,
        )
        phone.rest()
        phone.picture("card")
        assertTrue(phone.box(".card", "bottom") < phone.box(".altitude", "top"))

        phone.tap(phone.box(".card", "right") - 10, phone.box(".card", "bottom") - 10)
        phone.rest()
        waitForCard(open = true)
        phone.tapOn(".information")
        waitForCard(open = false)

        // A screen reader finds the line under its fixed name.
        phone.pick("Map information")
        waitForCard(open = true)
        phone.tap(phone.width / 2 + 100, phone.freeMap)
        waitForCard(open = false)
        phone.rest()
        assertEquals(ALPS, phone.coordinates)
    }

    /** VIEW-2 */
    @Test
    fun aLinkOpensInThePhonesBrowser() {
        val opened = mutableListOf<String?>()
        val browser =
            object : Instrumentation.ActivityMonitor() {
                override fun onStartActivity(intent: Intent): Instrumentation.ActivityResult? {
                    if (intent.action != Intent.ACTION_VIEW) return null
                    synchronized(opened) { opened += intent.dataString }
                    return Instrumentation.ActivityResult(Activity.RESULT_OK, null)
                }
            }
        InstrumentationRegistry.getInstrumentation().addMonitor(browser)
        launchMap()
        phone.page("window.before = 'the same page'")
        phone.tapOn(".information")
        waitForCard(open = true)
        for ((i, address) in
            listOf(
                "https://www.openstreetmap.org/copyright",
                "https://opentopomap.org/",
                "https://creativecommons.org/licenses/by-sa/3.0/",
                "https://mapterhorn.com/attribution/",
            ).withIndex()) {
            phone.page("document.querySelectorAll('.card a')[$i].id = 'link'")
            phone.tapOn("#link")
            waitUntil(address, 10) { synchronized(opened) { opened.size } == i + 1 }
            assertEquals(address, opened[i])
            phone.page("document.querySelector('#link').id = ''")
        }
        assertEquals(Lifecycle.State.RESUMED, scenario.state)
        assertEquals("the same page", phone.page("window.before"))
        waitForCard(open = true)
        assertEquals(ALPS, phone.coordinates)
    }
}
