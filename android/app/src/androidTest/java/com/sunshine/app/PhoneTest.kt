package com.sunshine.app

import android.app.Activity
import android.app.Instrumentation
import android.app.UiAutomation
import android.content.Intent
import android.content.SharedPreferences
import android.os.Build
import android.view.View
import android.view.ViewGroup
import android.view.inspector.WindowInspector
import android.widget.DatePicker
import android.widget.TimePicker
import androidx.core.content.edit
import androidx.lifecycle.Lifecycle
import androidx.test.core.app.ActivityScenario
import androidx.test.platform.app.InstrumentationRegistry
import com.sunshine.app.Phone.Companion.shell
import com.sunshine.app.Phone.Companion.waitFor
import com.sunshine.app.Phone.Companion.waitUntil
import java.util.TimeZone
import java.util.concurrent.CopyOnWriteArrayList
import kotlin.math.abs
import org.json.JSONObject
import org.junit.After
import org.junit.Assert.assertTrue
import org.junit.Before

/** What the tests of the app on a phone share: each starts the app anew, upright and with text of the usual size. */
abstract class PhoneTest {
    protected lateinit var scenario: ActivityScenario<MainActivity>
    protected lateinit var phone: Phone

    @Before
    fun start() {
        TileServer.reset()
        // A fresh install. The process is fresh, too (`build.gradle.kts`), so that nothing has opened these files yet.
        val context = InstrumentationRegistry.getInstrumentation().targetContext
        for (kept in listOf("tiles", "searches", "regions")) context.noBackupFilesDir.resolve(kept).deleteRecursively()
        for (file in listOf("settings", "state")) context.deleteSharedPreferences(file)
        keepSettings()
        Phone.connect()
        Phone.turn(UiAutomation.ROTATION_FREEZE_0)
        shell("settings put system font_scale 1.0")
        shell("settings put global animator_duration_scale 1")
        setTimeZone("Europe/Zurich")
    }

    @After
    fun stop() {
        // Android 15 opens an app on its side again that was closed so.
        Phone.turn(UiAutomation.ROTATION_FREEZE_0)
        // A test that this Android skips hasn't opened the app.
        if (::scenario.isInitialized) scenario.close()
        shell("settings put system font_scale 1.0")
    }

    /**
     * Puts a text in the place where the page finds it at the next start. What a page that has just closed still wants to
     * keep comes first.
     */
    protected fun keep(name: String, value: String, file: String = name) {
        InstrumentationRegistry.getInstrumentation().waitForIdleSync()
        kept(file).edit(commit = true) { putString(name, value) }
    }

    /** A file in which the app finds something at its next start. */
    protected fun kept(file: String): SharedPreferences =
        InstrumentationRegistry.getInstrumentation().targetContext.getSharedPreferences(file, 0)

    /** What an earlier start has left: these settings, and that its user has seen the hint. */
    protected fun keepSettings(vararg settings: Pair<String, Any>) =
        keep("settings", JSONObject(mapOf("hintDismissed" to true, *settings)).toString())

    protected fun setTimeZone(name: String) {
        shell("cmd alarm set-timezone $name")
        waitUntil("the time zone $name") { TimeZone.getDefault().id == name }
    }

    protected fun launch(view: String = ALPS) {
        scenario = ActivityScenario.launch(MainActivity::class.java)
        phone = Phone()
        waitUntil("the view $view") { phone.coordinates == view }
        assertTrue("The phone is upright", phone.width < phone.height)
    }

    protected fun launchMap() {
        launch()
        tilesArrive()
    }

    /** The line with the sun periods. It is empty while they are computed. */
    protected val periods: String?
        get() = phone.text(".answer p")

    protected fun sunIsThere() = waitUntil("the sun of the place") { !periods.isNullOrEmpty() }

    protected val date: String?
        get() = phone.text("[data-opens=date]")

    protected val time: String?
        get() = phone.text("[data-opens=time]")

    protected fun launchAtInterlaken(zoom: Int = 13) {
        keep("state", """{"view":{"lat":46.6863,"lon":7.8632,"zoom":$zoom}}""")
        launch(INTERLAKEN)
        sunIsThere()
    }

    /** Notes the action and the address of what the app wants to open outside itself, instead of opening it. */
    protected fun noteOpened(): List<String> {
        val opened = CopyOnWriteArrayList<String>()
        val monitor =
            object : Instrumentation.ActivityMonitor() {
                override fun onStartActivity(intent: Intent): Instrumentation.ActivityResult? {
                    if (intent.flags and Intent.FLAG_ACTIVITY_NEW_TASK == 0 || intent.component != null) return null
                    opened += listOfNotNull(intent.action, intent.dataString).joinToString(" ")
                    return Instrumentation.ActivityResult(Activity.RESULT_OK, null)
                }
            }
        InstrumentationRegistry.getInstrumentation().addMonitor(monitor)
        return opened
    }

    protected fun onMain(run: () -> Unit) = InstrumentationRegistry.getInstrumentation().runOnMainSync(run)

    private fun <T : View> find(kind: Class<T>, view: View): T? =
        if (kind.isInstance(view)) kind.cast(view)
        else (view as? ViewGroup)?.let { group -> (0 until group.childCount).firstNotNullOfOrNull { find(kind, group.getChildAt(it)) } }

    /** One of the phone's own pickers, while it is open. */
    private fun <T : View> picker(kind: Class<T>): T? {
        var found: T? = null
        onMain { found = WindowInspector.getGlobalWindowViews().firstNotNullOfOrNull { find(kind, it) } }
        return found
    }

    protected val datePicker: DatePicker?
        get() = picker(DatePicker::class.java)

    protected val timePicker: TimePicker?
        get() = picker(TimePicker::class.java)

    protected fun openDatePicker(): DatePicker {
        phone.tapOn("[data-opens=date]")
        return waitFor("the date picker", 10) { datePicker }.also { phone.rest() }
    }

    protected fun openTimePicker(): TimePicker {
        phone.tapOn("[data-opens=time]")
        return waitFor("the clock picker", 10) { timePicker }.also { phone.rest() }
    }

    protected fun waitUntilClosed() {
        waitUntil("the picker to close", 10) { datePicker == null && timePicker == null }
        phone.rest()
    }

    protected fun choose(year: Int, month: Int, day: Int) {
        val picker = openDatePicker()
        onMain { picker.updateDate(year, month - 1, day) }
        phone.press("OK")
        waitUntilClosed()
    }

    protected fun choose(hour: Int, minute: Int) {
        val picker = openTimePicker()
        onMain { picker.hour = hour; picker.minute = minute }
        phone.press("OK")
        waitUntilClosed()
    }

    /** The title of the dialog or the page that the user sees, or `Map`. */
    protected val front: String?
        get() = phone.page("(document.querySelector('dialog h2') ?? document.querySelector('.page:not([inert]) h1'))?.textContent ?? 'Map'") as? String

    protected fun waitForFront(title: String) {
        waitUntil(title, 10) { front == title }
        // The way back goes to the shell with a message.
        phone.rest()
    }

    protected fun back() = shell("input keyevent KEYCODE_BACK")

    protected fun openSettings() {
        phone.tapOn(".open-settings")
        waitForFront("Settings")
    }

    /** Taps on an element of the page, wherever it is. */
    protected fun scrollToAndTap(selector: String) {
        phone.page("document.querySelector('$selector').scrollIntoView({ block: 'center' })")
        phone.tapOn(selector)
    }

    /** Opens the dialog or the page of an entry of the settings. */
    protected fun open(name: String, title: String) {
        scrollToAndTap("[data-opens=$name]")
        waitForFront(title)
    }

    protected fun value(name: String) = phone.page("document.querySelector('[data-opens=$name] small').textContent") as? String

    protected fun turnToItsSide() {
        Phone.turn(UiAutomation.ROTATION_FREEZE_90)
        waitUntil("the phone on its side") { phone.width > phone.height }
        phone.rest()
    }

    /** While the state of the app's screen changes, it can't be read. */
    protected fun waitForState(state: Lifecycle.State, seconds: Int = 60) =
        waitUntil("the app's screen to be $state", seconds) {
            try {
                scenario.state == state
            } catch (_: NullPointerException) {
                false
            }
        }

    protected fun leave() {
        shell("input keyevent KEYCODE_HOME")
        waitForState(Lifecycle.State.CREATED)
    }

    protected fun comeBack() {
        shell("am start -n com.sunshine.app/.MainActivity --activity-single-top")
        waitForState(Lifecycle.State.RESUMED)
        phone.rest()
    }

    protected fun tilesArrive() {
        var before = emptyList<Long?>()
        waitUntil("the tiles") {
            Thread.sleep(400)
            val now = TileServer.everything().map { it.end }
            (now.isNotEmpty() && null !in now && now == before).also { before = now }
        }
    }

    /** Else the first download of the app leads to a question (REG-5). */
    protected fun allowNotifications() {
        if (Build.VERSION.SDK_INT >= 33) shell("pm grant com.sunshine.app android.permission.POST_NOTIFICATIONS")
    }

    /** The results of one of the tests' own pages (`app/contract`), by the name of the check. */
    protected fun resultsOf(page: String): Map<String, String> {
        allowNotifications()
        phone.load("${MainActivity.ORIGIN}/contract/$page")
        waitUntil("the page $page", 180) { phone.page("document.title") == "done" }
        val results = JSONObject(phone.page("document.body.textContent") as String)
        return results.keys().asSequence().associateWith(results::getString)
    }

    protected fun assertNear(expected: Double, actual: Double, by: Double) =
        assertTrue("$actual in place of $expected", abs(actual - expected) <= by)

    protected companion object {
        const val ALPS = "46.8182° N, 8.2275° E"
        /** The same in the Swiss grid. */
        const val LV95 = "2'660'201, 1'185'530"
        const val INTERLAKEN = "46.6863° N, 7.8632° E"
    }
}
