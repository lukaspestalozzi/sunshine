package com.sunshine.app

import android.app.UiAutomation
import androidx.core.content.edit
import androidx.test.core.app.ActivityScenario
import androidx.test.platform.app.InstrumentationRegistry
import com.sunshine.app.Phone.Companion.shell
import com.sunshine.app.Phone.Companion.waitUntil
import java.util.TimeZone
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
        context.noBackupFilesDir.resolve("tiles").deleteRecursively()
        context.deleteSharedPreferences("settings")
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

    /** Puts a text in the place where the page finds it at the next start. */
    protected fun keep(name: String, value: String) =
        InstrumentationRegistry.getInstrumentation().targetContext.getSharedPreferences("settings", 0).edit(commit = true) { putString(name, value) }

    /** What an earlier start has left: these settings, and that its user has seen the hint. */
    protected fun keepSettings(vararg settings: Pair<String, Any>) =
        keep("settings", JSONObject(mapOf("hintDismissed" to true, *settings)).toString())

    protected fun setTimeZone(name: String) {
        shell("cmd alarm set-timezone $name")
        waitUntil("the time zone $name") { TimeZone.getDefault().id == name }
    }

    protected fun launch(view: String = ALPS) {
        scenario = ActivityScenario.launch(MainActivity::class.java)
        phone = Phone(scenario)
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

    protected fun tilesArrive() {
        var before = emptyList<Long?>()
        waitUntil("the tiles") {
            Thread.sleep(400)
            val now = TileServer.everything().map { it.end }
            (now.isNotEmpty() && null !in now && now == before).also { before = now }
        }
    }

    /** The results of one of the tests' own pages (`app/contract`), by the name of the check. */
    protected fun resultsOf(page: String): Map<String, String> {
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
    }
}
