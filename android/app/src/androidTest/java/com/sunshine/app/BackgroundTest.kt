package com.sunshine.app

import android.app.Notification
import android.app.NotificationManager
import android.app.job.JobScheduler
import android.os.Build
import androidx.lifecycle.Lifecycle
import androidx.test.core.app.ActivityScenario
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import com.sunshine.app.Phone.Companion.report
import com.sunshine.app.Phone.Companion.shell
import com.sunshine.app.Phone.Companion.waitFor
import com.sunshine.app.Phone.Companion.waitUntil
import org.json.JSONObject
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Assume.assumeTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith

/** A download while nobody looks at the app (REG-5, ANDROID-3). Its page has no part in it: these tests also run with an old web view. */
@RunWith(AndroidJUnit4::class)
class BackgroundTest : PhoneTest() {
    private val context = InstrumentationRegistry.getInstrumentation().targetContext
    private val notices = context.getSystemService(NotificationManager::class.java)
    private val jobs = context.getSystemService(JobScheduler::class.java)
    private lateinit var regions: Regions

    @Before
    fun openTheApp() {
        allowNotifications()
        scenario = ActivityScenario.launch(MainActivity::class.java)
        onMain { regions = Sunshine.of(context).regions }
    }

    @After
    fun endTheDownload() {
        shell("cmd deviceidle unforce")
        shell("dumpsys battery reset")
        shell("cmd devicestoragemonitor reset -f")
        shell("input keyevent KEYCODE_WAKEUP")
        shell("wm dismiss-keyguard")
        Phone.connect()
        for (id in 1L..2L) regions.delete(id)
        waitUntil("the end of the download") { !regions.isUnfinished }
        // It may still wait for its next try.
        if (Build.VERSION.SDK_INT >= 34) jobs.cancel(1)
        waitUntil("the end of the job") { jobs.allPendingJobs.isEmpty() }
    }

    /** Images of zoom 12, one after the other. */
    private fun download(id: Long, images: Int) {
        val row = TileRange(12, 1, id.toInt(), images, id.toInt())
        regions.add(id, """{"area":[7.8,46.6,7.9,46.5]}""", mapOf(Server.MAP to listOf(row), Server.ELEVATION to emptyList()))
    }

    /** The requests for them. The page asks for the images of its own map. */
    private fun regionLog() = TileServer.log().filter { it.zoom == 12 && it.column <= 150 }

    private val states: List<String>
        get() {
            val list = JSONObject(regions.content).getJSONArray("regions")
            return List(list.length()) { list.getJSONObject(it).getString("state") }
        }

    private fun waitForStates(vararg names: String, seconds: Int = 90) =
        waitUntil("${names.toList()}, not $states", seconds) { states == names.toList() }

    private val notice: Notification?
        get() = notices.activeNotifications.also { assertTrue("${it.toList()}", it.size <= 1) }.firstOrNull()?.notification

    private val Notification.percent
        get() = extras.getInt(Notification.EXTRA_PROGRESS)

    private fun waitForNotice() = waitFor("the notification", 60) { notice }

    /** E07-REQ-21, E07-REQ-22, E07-REQ-17: two regions in a row, in the deepest sleep that a phone has. */
    @Test
    fun aDownloadEndsByItselfWithTheScreenOff() {
        download(1, images = 60)
        download(2, images = 60)
        val first = waitForNotice()
        val channel = notices.getNotificationChannel(first.channelId)
        assertEquals("Offline downloads", channel.name)
        assertEquals("Silent", NotificationManager.IMPORTANCE_LOW, channel.importance)
        assertEquals(Notification.CATEGORY_PROGRESS, first.category)
        assertTrue("Ongoing", first.flags and Notification.FLAG_ONGOING_EVENT != 0)
        leave()
        shell("input keyevent KEYCODE_SLEEP")
        shell("dumpsys battery unplug")
        shell("cmd deviceidle enable deep")
        report("In the background: " + shell("cmd deviceidle force-idle deep").trim())
        val seen = mutableListOf<Int>()
        waitUntil("the end", 120) {
            notice?.run {
                assertEquals("Downloading offline map", extras.getString(Notification.EXTRA_TITLE))
                assertEquals("$percent %", extras.getString(Notification.EXTRA_TEXT))
                assertEquals(100, extras.getInt(Notification.EXTRA_PROGRESS_MAX))
                if (seen.lastOrNull() != percent) seen += percent
            }
            !regions.isUnfinished
        }
        report("The notification showed: $seen")
        assertEquals(listOf("complete", "complete"), states)
        assertTrue("$seen", seen.size > 20 && seen.zipWithNext().count { (one, next) -> next < one } == 1 && seen.max() < 100)
        waitUntil("the notification to go", 10) { notice == null }
        waitUntil("the job to end", 10) { jobs.allPendingJobs.isEmpty() }
        val starts = regionLog().map { it.start }
        assertEquals(120, regionLog().map { it.path }.toSet().size)
        assertEquals(120, starts.size)
        val most = starts.maxOf { one -> starts.count { it in one until one + 950 } }
        assertTrue("$most in a second", most <= 5)
    }

    /** E07-REQ-19, E07-REQ-20, E07-REQ-22, KEEP-3 */
    @Test
    fun inTheBackgroundItWaitsForTheNetworkAndForStorageAndGoesOn() {
        download(1, images = 150)
        waitForNotice()
        leave()
        Phone.disconnect()
        waitForStates("no network")
        waitUntil("the notification to go", 30) { notice == null }
        val before = regionLog().size
        Thread.sleep(2000)
        assertEquals(before, regionLog().size)
        Phone.connect()
        waitForStates("downloading")
        // Android 12 and 13 may refuse it, because the app isn't visible.
        if (Build.VERSION.SDK_INT !in 31..33) waitForNotice()
        shell("cmd devicestoragemonitor force-low -f")
        waitForStates("no storage")
        waitUntil("the notification to go", 30) { notice == null }
        shell("cmd devicestoragemonitor reset -f")
        waitForStates("complete")
        assertEquals(150, regionLog().map { it.path }.toSet().size)
        assertEquals(150, regionLog().size)
        comeBackInFront()
    }

    /** E07-REQ-20, E07-REQ-22: for a server that fails for long, the phone isn't kept awake. */
    @Test
    fun whileTheServerFailsForLongThereIsNoNotification() {
        download(1, images = 100)
        waitForNotice()
        leave()
        TileServer.rule("status" to 503)
        waitForStates("no server")
        waitUntil("the notification to go", 60) { notice == null }
        TileServer.rule()
        // From Android 14 on, the phone knows of the job, but begins it only when it next has a reason to look at its jobs.
        if (Build.VERSION.SDK_INT >= 34) waitUntil("the job") { "Running" in shell("cmd jobscheduler run -f $APP 1") }
        if (Build.VERSION.SDK_INT !in 31..33) waitForNotice()
        waitForStates("complete", seconds = 120)
        waitUntil("the notification to go", 10) { notice == null }
    }

    /** E07-REQ-21: the phone lets the job end after a while, or the user has taken away the right to such jobs. */
    @Test
    fun withoutTheRightToAJobOfItsKindTheDownloadGoesOnWithoutTheNotification() {
        assumeTrue(Build.VERSION.SDK_INT >= 34)
        shell("appops set $APP RUN_USER_INITIATED_JOBS deny")
        try {
            download(1, images = 60)
            waitUntil("the job") { "active" in shell("cmd jobscheduler get-job-state $APP 1") }
            leave()
            waitUntil("the end", 60) {
                assertNull(notice)
                states == listOf("complete")
            }
        } finally {
            shell("appops set $APP RUN_USER_INITIATED_JOBS allow")
        }
    }

    /**
     * E07-REQ-21, E07-REQ-22: when the phone or the user has stopped the job, the app in front asks for a new one. Up to
     * Android 13, WorkManager goes on with a foreground job that the phone's scheduler stops.
     */
    @Test
    fun afterAStopTheAppInFrontAsksForTheJobAgain() {
        assumeTrue(Build.VERSION.SDK_INT >= 34)
        download(1, images = 150)
        waitForNotice()
        leave()
        shell("cmd jobscheduler cancel $APP")
        waitUntil("the notification to go", 30) { notice == null }
        comeBackInFront()
        waitForNotice()
        regions.delete(1)
        waitUntil("the notification to go", 30) { notice == null }
    }

    /** E07-REQ-22: also how it looks, where the simulated phone has a place for notifications. */
    @Test
    fun theNotificationOpensSunshine() {
        download(1, images = 100)
        val opens = waitForNotice().contentIntent
        leave()
        if ("com.android.systemui" in shell("pm list packages com.android.systemui").lines().map { it.removePrefix("package:") }) {
            shell("cmd statusbar expand-notifications")
            Thread.sleep(3000)
            Phone().picture("download-notification")
            shell("cmd statusbar collapse")
        }
        opens.send()
        waitUntil("the app in front") { scenario.state == Lifecycle.State.RESUMED }
    }

    private fun comeBackInFront() {
        shell("am start -n $APP/.MainActivity --activity-single-top")
        waitUntil("the app in front") { scenario.state == Lifecycle.State.RESUMED }
    }

    private companion object {
        const val APP = "com.sunshine.app"
    }
}
