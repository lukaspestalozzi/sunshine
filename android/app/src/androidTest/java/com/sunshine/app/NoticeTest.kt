package com.sunshine.app

import android.app.NotificationManager
import android.os.Build
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import androidx.test.uiautomator.By
import androidx.test.uiautomator.UiDevice
import androidx.test.uiautomator.Until
import com.sunshine.app.Phone.Companion.waitUntil
import org.json.JSONObject
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assume.assumeTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith

/**
 * The question for notifications (REG-5). The phone keeps the answers. So each of these tests begins without any, because the
 * phone has forgotten the app (`clearPackageData`).
 */
@RunWith(AndroidJUnit4::class)
class NoticeTest : PhoneTest() {
    private val instrumentation = InstrumentationRegistry.getInstrumentation()
    private val device = UiDevice.getInstance(instrumentation)
    private val notices = instrumentation.targetContext.getSystemService(NotificationManager::class.java)

    @Before
    fun beginWithoutAnAnswer() {
        assumeTrue("Before Android 13, nothing is asked", Build.VERSION.SDK_INT >= 33)
        assertEquals("There is no answer yet", false, notices.areNotificationsEnabled())
        Phone.makeResults()
        launch()
    }

    @After
    fun keepPictures() = Phone.keepResults()

    private val isAsked: Boolean
        get() = device.hasObject(By.pkg("com.android.permissioncontroller"))

    private fun choose(name: String) {
        val button = By.res("com.android.permissioncontroller", "permission_$name")
        // While the dialog is still opening, a slow phone can lose a tap.
        repeat(3) {
            checkNotNull(device.wait(Until.findObject(button), 20_000)) { "There is no $name" }.click()
            if (device.wait(Until.gone(By.pkg("com.android.permissioncontroller")), 5_000)) return
        }
        throw AssertionError("The dialog is still open")
    }

    /** As the page does it after a tap on `Download visible area`: a few images of zoom 12. */
    private fun download(id: Int, images: Int) {
        val range = """{ source: "map", z: 12, west: 1, north: $id, east: $images, south: $id }"""
        phone.page("""sunshineAddRegion.postMessage(JSON.stringify({ id: $id, text: '{"area":[7.8,46.6,7.9,46.5]}', ranges: [$range] }))""")
    }

    private val states: List<String>
        get() {
            lateinit var content: String
            onMain { content = Sunshine.of(instrumentation.targetContext).regions.content }
            val list = JSONObject(content).getJSONArray("regions")
            return List(list.length()) { list.getJSONObject(it).getString("state") }
        }

    private fun waitUntilComplete(regions: Int) = waitUntil("$regions regions") { states == List(regions) { "complete" } }

    /** E07-REQ-23 */
    @Test
    fun theDownloadRunsWhateverTheAnswerIsAndTheQuestionEndsAfterTwoRefusals() {
        for ((id, refusal) in listOf(1 to "deny_button", 2 to "deny_and_dont_ask_again_button")) {
            download(id, images = 5)
            choose(refusal)
            waitUntilComplete(id)
        }
        download(3, images = 5)
        waitUntilComplete(3)
        assertEquals(false, isAsked)
    }

    /** E07-REQ-22, E07-REQ-23 */
    @Test
    fun onceItIsAllowedTheNotificationComesWithTheRunningDownload() {
        download(1, images = 100)
        device.wait(Until.hasObject(By.pkg("com.android.permissioncontroller")), 20_000)
        phone.picture("notice-question")
        choose("allow_button")
        waitUntil("the notification", 30) { notices.activeNotifications.size == 1 }
        waitUntilComplete(1)
        download(2, images = 5)
        waitUntilComplete(2)
        assertEquals(false, isAsked)
    }
}
