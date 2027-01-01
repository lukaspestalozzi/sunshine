package com.sunshine.app

import android.accessibilityservice.AccessibilityServiceInfo
import android.content.pm.PackageManager
import android.location.Location
import android.location.LocationManager
import android.os.Build
import android.os.Bundle
import android.os.Process
import android.os.SystemClock
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import androidx.test.uiautomator.By
import androidx.test.uiautomator.UiDevice
import androidx.test.uiautomator.Until
import com.sunshine.app.Phone.Companion.report
import com.sunshine.app.Phone.Companion.shell
import com.sunshine.app.Phone.Companion.waitFor
import com.sunshine.app.Phone.Companion.waitUntil
import java.util.Timer
import kotlin.concurrent.fixedRateTimer
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Assume.assumeTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith

/**
 * The user's location, through the phone's own dialogs and its own service. Access is no more to be taken away while an app
 * runs. So each of these tests begins without any, because the phone has forgotten the app (`clearPackageData`).
 */
@RunWith(AndroidJUnit4::class)
class LocationTest : PhoneTest() {
    private val instrumentation = InstrumentationRegistry.getInstrumentation()
    private val device = UiDevice.getInstance(instrumentation)
    private val manager = instrumentation.targetContext.getSystemService(LocationManager::class.java)

    /** Where the app gets its positions from. */
    private val source = if (Build.VERSION.SDK_INT >= 31) LocationManager.FUSED_PROVIDER else LocationManager.GPS_PROVIDER

    /** Gives the phone the same position every second, as satellites do. */
    private var timer: Timer? = null

    @Before
    fun beginWithoutAccess() {
        assertEquals("The app has no access yet", "missing", access())
        Phone.makeResults()
        switchLocation(true)
        shell("appops set $APP android:mock_location allow")
    }

    @After
    fun giveBackTheService() {
        timer?.cancel()
        // A button that still pulsed would keep a slow phone from closing the app.
        switchLocation(false)
        manager.allProviders.filter { it == source || it == LocationManager.NETWORK_PROVIDER }.forEach { runCatching { manager.removeTestProvider(it) } }
        switchLocation(true)
        Phone.keepResults()
    }

    private fun access() =
        instrumentation.targetContext.packageManager.let { packages ->
            fun has(name: String) = packages.checkPermission("android.permission.ACCESS_${name}_LOCATION", APP) == 0
            if (has("FINE")) "precise" else if (has("COARSE")) "approximate" else "missing"
        }

    private fun allow(vararg names: String) = names.forEach { shell("pm grant $APP android.permission.ACCESS_${it}_LOCATION") }

    private fun allowPrecise() = allow("COARSE", "FINE")

    private fun switchLocation(isOn: Boolean) {
        shell("settings put secure location_mode ${if (isOn) 3 else 0}")
        waitUntil("the location to be switched ${if (isOn) "on" else "off"}", 20) { manager.isLocationEnabled == isOn }
    }

    /** Whether a test has taken the place of [source] already. */
    private var pretends = false

    /** Takes the place of the phone's own source of positions. */
    private fun pretend(source: String) {
        runCatching { manager.removeTestProvider(source) }
        @Suppress("DEPRECATION")
        manager.addTestProvider(source, false, false, false, false, true, true, true, 1, 1)
        manager.setTestProviderEnabled(source, true)
        if (source == this.source) pretends = true
    }

    private fun give(source: String, lat: Double, lon: Double, accuracyM: Float) {
        val location =
            Location(source).apply {
                latitude = lat
                longitude = lon
                accuracy = accuracyM
                time = System.currentTimeMillis()
                elapsedRealtimeNanos = SystemClock.elapsedRealtimeNanos()
            }
        // Android 10 makes its approximate position from this copy, which the network's own source puts there.
        val copy = Bundle().apply { putParcelable("noGPSLocation", Location(location)) }
        if (source == LocationManager.NETWORK_PROVIDER) location.extras = copy
        manager.setTestProviderLocation(source, location)
    }

    /** The user stands there from now on. */
    private fun standAt(lat: Double, lon: Double, accuracyM: Float = 5f) {
        // Once is enough. To take the place again, the phone's own source comes back for a moment, and an app that listens
        // by then gets the simulated phone's own place: the map once started in California (Android 10).
        if (!pretends) pretend(source)
        timer?.cancel()
        timer = fixedRateTimer(period = 1000) { give(source, lat, lon, accuracyM) }
    }

    /** `idle`, `waiting` or `ready` (POS-1). */
    private val state: String?
        get() = phone.page("document.querySelector('.open-location').dataset.state") as? String

    private val notice: String?
        get() = phone.text(".of-location")

    private fun waitForState(name: String) = waitUntil("the button to be $name, not $state") { state == name }

    private fun waitForNotice(text: String) = waitUntil("the notice $text", 10) { notice == text }

    private fun tapLocation() = phone.tapOn(".open-location")

    /** A button of the phone's dialog. Its names in the system are the same since Android 10. */
    private fun choice(name: String) = By.res("com.android.permissioncontroller", "permission_$name")

    private val isAsked: Boolean
        get() = device.hasObject(By.pkg("com.android.permissioncontroller"))

    private fun choose(vararg names: String) {
        for (name in names) device.wait(Until.findObject(choice(name)), 20_000).also { checkNotNull(it) { "There is no $name" } }.click()
        waitUntil("the dialog to close", 20) { !isAsked }
    }

    /** E06-REQ-11: the two, and none for the background. */
    @Test
    fun theAppWantsNoOtherAccessToTheLocation() {
        val wanted = instrumentation.targetContext.packageManager.getPackageInfo(APP, PackageManager.GET_PERMISSIONS).requestedPermissions
        assertEquals(
            setOf("android.permission.ACCESS_COARSE_LOCATION", "android.permission.ACCESS_FINE_LOCATION"),
            wanted!!.filter { "LOCATION" in it }.toSet(),
        )
    }

    /** E06-REQ-10, E06-REQ-11, E06-REQ-12, E06-REQ-04, E06-REQ-08, E06-REQ-19, E06-REQ-23 */
    @Test
    fun theFirstTapAsksAndGoesThere() {
        standAt(46.6456, 7.6543)
        launchMap()
        Thread.sleep(5000)
        leave()
        comeBack()
        assertEquals("No tap, no question", listOf(false, "idle", null), listOf(isAsked, state, notice))
        tapLocation()
        val choices =
            when {
                Build.VERSION.SDK_INT >= 31 ->
                    listOf("location_accuracy_radio_fine", "location_accuracy_radio_coarse", "allow_foreground_only_button", "allow_one_time_button", "deny_button")
                else -> listOf("allow_foreground_only_button", "deny_button")
            }
        for (one in choices) assertTrue("There is no $one", device.wait(Until.hasObject(choice(one)), 20_000))
        phone.picture("location-dialog")
        choose("allow_foreground_only_button")
        waitUntil("the user's place", 20) { phone.coordinates == "46.6456° N, 7.6543° E" }
        assertEquals("ready", state)
        assertEquals(null, notice)
        assertNear(13.0, phone.zoom(), 0.06)
        waitUntil("the red dot in the ring", 10) { hasRedDot("location") }
        // The dot stays at its place when the map moves.
        val y = phone.freeMap
        phone.fingers({ 200 + 60 * it to y })
        phone.rest()
        assertTrue("The dot has moved with the map", hasRedDot("location-moved", 60.0))
    }

    /** Whether the dot is so far to the right of the crosshair, whose own point covers the middle of the dot. */
    private fun hasRedDot(picture: String, right: Double = 0.0): Boolean {
        val (x, y) = phone.box(".crosshair", "left") + 12 + 4 to phone.box(".crosshair", "top") + 12
        val (red, green, blue) = phone.colourAt(phone.picture(picture), x + right, y)
        return red > 150 && green < 90 && blue < 90
    }

    /** E06-REQ-16, E06-REQ-20 */
    @Test
    fun theApproximateLocationIsSaidAtEveryTap() {
        assumeTrue("This Android lets the user choose", Build.VERSION.SDK_INT >= 31)
        standAt(46.6456, 7.6543)
        launchMap()
        tapLocation()
        choose("location_accuracy_radio_coarse", "allow_foreground_only_button")
        assertEquals("approximate", access())
        waitForNotice(APPROXIMATE)
        phone.picture("location-approximate")
        waitForState("ready")
        assertTrue(phone.coordinates, Math.abs(phone.latitude - 46.6456) <= 0.04 && Math.abs(phone.longitude - 7.6543) <= 0.04)
        val place = phone.coordinates
        for (i in 1..2) {
            waitUntil("the end of the notice", 20) { notice == null }
            phone.fingers({ 200 + 60 * it to phone.freeMap })
            phone.rest()
            tapLocation()
            waitForNotice(APPROXIMATE)
            waitUntil("the place again", 10) { phone.coordinates == place }
        }
    }

    /**
     * E06-REQ-20, INV-1: Android puts an approximate position no farther off than the app takes for its circle, which is the
     * reported accuracy or 0.04° each way (POS-2). The tests of the page look at the circle.
     */
    @Test
    fun theRealPlaceLiesWithinTheCircleOfTheApproximateLocation() {
        allow("COARSE")
        // A phone says its location only to an app in front.
        launch()
        // Android 10 takes an approximate position only from the network.
        val source = if (Build.VERSION.SDK_INT >= 31) source else LocationManager.NETWORK_PROVIDER
        val between = FloatArray(1)
        val outside =
            (0 until 20).mapNotNull { i ->
                val (lat, lon) = 45.9 + 0.0713 * i to 6.9 + (0.1931 * i) % 3
                // With another source the phone also chooses another place to be off.
                pretend(source)
                give(source, lat, lon, 5f)
                val said = waitFor("an approximate position", 20) { manager.getLastKnownLocation(source) }
                Location.distanceBetween(lat, lon, said.latitude, said.longitude, between)
                val off = between[0]
                Location.distanceBetween(said.latitude, said.longitude, said.latitude - 0.04, said.longitude + 0.04, between)
                report("APPROXIMATE $lat, $lon is $off m off, said ${said.accuracy} m")
                assertTrue("The position isn't exact", off > 1)
                "$lat, $lon".takeIf { off > maxOf(said.accuracy, between[0]) }
            }
        assertEquals(emptyList<String>(), outside)
    }

    /** E06-REQ-13 */
    @Test
    fun aRefusalForGoodLeadsToTheSettings() {
        val opened = noteOpened()
        standAt(46.6456, 7.6543)
        launchMap()
        tapLocation()
        choose("deny_button")
        waitForState("idle")
        assertEquals(null, notice)
        tapLocation()
        choose("deny_and_dont_ask_again_button")
        waitForState("idle")
        assertEquals(null, notice)
        tapLocation()
        waitForNotice("Location access is off for Sunshine.Settings")
        assertEquals(listOf(false, "idle"), listOf(isAsked, state))
        phone.rest()
        phone.picture("location-refused")
        phone.tapOn(".of-location button")
        waitUntil("the settings of the app", 10) { opened == listOf("android.settings.APPLICATION_DETAILS_SETTINGS package:$APP") }
        leave()
        allowPrecise()
        comeBack()
        // The dot comes, and the map waits for the next tap.
        waitForState("ready")
        assertEquals(listOf(null, ALPS), listOf(notice, phone.coordinates))
        tapLocation()
        waitUntil("the user's place", 10) { phone.coordinates == "46.6456° N, 7.6543° E" }
    }

    /** E06-REQ-14, E06-REQ-07 */
    @Test
    fun aSwitchedOffLocationIsSaid() {
        val opened = noteOpened()
        allowPrecise()
        // Without a position, the button waits until the switch goes off. The simulated phone would have one of its own.
        pretend(source)
        switchLocation(false)
        launchMap()
        tapLocation()
        waitForNotice("Location is switched off.Settings")
        assertEquals("idle", state)
        phone.rest()
        phone.picture("location-off")
        phone.tapOn(".of-location button")
        waitUntil("the settings of the location", 10) { opened == listOf("android.settings.LOCATION_SOURCE_SETTINGS") }
        leave()
        switchLocation(true)
        comeBack()
        assertEquals(listOf(null, "idle"), listOf(notice, state))
        tapLocation()
        waitForState("waiting")
        switchLocation(false)
        waitForState("idle")
        switchLocation(true)
        standAt(46.6456, 7.6543)
        waitForState("ready")
        assertEquals(ALPS, phone.coordinates)
    }

    /** E06-REQ-25, E06-REQ-26: what the phone finds out by itself, without a network and without Google. */
    @Test
    fun thePhoneItselfSaysWhereItIs() {
        val packages = instrumentation.targetContext.packageManager.getInstalledPackages(0).map { it.packageName }
        assertTrue("The phone has no Google Play services", "com.google.android.gms" !in packages)
        allowPrecise()
        Phone.disconnect()
        launch()
        tapLocation()
        waitUntil("a position", 90) { state == "ready" }
        // A position that came before the tap makes the button ready at once, while the map has yet to go there.
        waitUntil("the map to go there", 10) { phone.coordinates != ALPS }
        phone.rest()
        report("THE PHONE SAYS ${phone.coordinates}")
    }

    /** What the app asks of the phone's service at the moment. Its name also stands beside the source that the test plays. */
    private fun questions(): List<String> {
        val lines = shell("dumpsys location").lines()
        return lines.takeWhile { "vent Log" !in it && "istorical" !in it }.filter { APP in it && "10000000" !in it && "identity=" !in it }
    }

    /** E06-REQ-24, E06-REQ-21, E06-REQ-07 */
    @Test
    fun positionsComeOnlyWhileTheMapIsInFront() {
        allowPrecise()
        standAt(46.6456, 7.6543)
        launchMap()
        phone.page("window.times = []; addEventListener('sunshineposition', (event) => window.times.push(event.detail.time))")
        fun came() = (phone.page("window.times.length") as Number).toInt()
        waitForState("ready")
        waitUntil("three positions", 20) { came() >= 3 }
        report("QUESTIONS ${questions()}")
        assertTrue("The phone is asked", questions().isNotEmpty())
        openSettings()
        val under = came()
        Thread.sleep(5000)
        assertEquals("under a page", under, came())
        assertEquals("under a page", emptyList<String>(), questions())
        back()
        waitForFront("Map")
        waitUntil("another position", 10) { came() > under }
        leave()
        phone.rest()
        val behind = came()
        Thread.sleep(5000)
        assertEquals("in the background", behind, came())
        assertEquals("in the background", emptyList<String>(), questions())
        comeBack()
        waitForState("ready")
        // The phone gives the last position again, but until a new one comes, it is an old one.
        timer!!.cancel()
        Thread.sleep(1500)
        // The phone's last position can be one that the app never got: Android 10 keeps every one, but hands on none that
        // comes less than 900 ms after the one before, as after a late tick of the timer. So the last one comes alone.
        val last = came()
        give(source, 46.6456, 7.6543, 5f)
        waitUntil("the last position", 10) { came() > last }
        phone.rest()
        leave()
        comeBack()
        Thread.sleep(1500)
        assertEquals("The times of the last positions: ${phone.page("window.times.slice(-4).join()")}", "idle", state)
        standAt(46.6456, 7.6543)
        waitForState("ready")
    }

    /** E06-REQ-31, INV-5 */
    @Test
    fun thePositionStaysOnThePhone() {
        val digits = listOf("46.6456", "7.6543")
        val folder = instrumentation.targetContext.dataDir
        fun holds(text: String) = digits.any { it in text }
        fun files() = folder.walk().filter { it.isFile && holds(it.readText(Charsets.ISO_8859_1)) }.map { it.name }.toList()
        allowPrecise()
        standAt(46.645612, 7.654312)
        launchMap()
        waitForState("ready")
        tilesArrive()
        val asked = TileServer.everything().map { it.path }.toSet()
        leave()
        phone.rest()
        assertEquals("The dot alone is in no file", emptyList<String>(), files())
        comeBack()
        waitForState("ready")
        assertEquals("The dot alone asks for nothing", asked, TileServer.everything().map { it.path }.toSet())
        tapLocation()
        waitUntil("the user's place", 10) { phone.coordinates == "46.6456° N, 7.6543° E" }
        tilesArrive()
        leave()
        phone.rest()
        assertEquals("After a tap it is the last view", listOf("state.xml"), files())
        assertTrue(TileServer.everything().none { holds(it.path) })
        val said = shell("logcat -d --pid=${Process.myPid()}").lines().filter { holds(it) && "TestRunner" !in it }
        assertEquals("The log", emptyList<String>(), said)
    }

    /** E06-REQ-27, E06-REQ-05, E06-REQ-08 */
    @Test
    fun startsWhereTheUserIs() {
        allowPrecise()
        keepSettings("startAt" to "My location")
        pretend(source)
        launch()
        waitForState("waiting")
        phone.picture("location-start")
        phone.page("window.got = 0; addEventListener('sunshineposition', () => window.got++)")
        // Says what the page shows, when the map doesn't come: this failed once on Android 10 without a known cause.
        fun waitForMapAt(coordinates: String, name: String) =
            try {
                waitUntil(name, 20) { phone.coordinates == coordinates }
            } catch (error: AssertionError) {
                val seen = "the map is at ${phone.coordinates}, the button is $state, ${phone.page("window.got")} positions came"
                throw AssertionError("${error.message}: $seen", error)
            }
        standAt(46.6512, 7.6601, 800f)
        waitForMapAt("46.6512° N, 7.6601° E", "the rough place")
        standAt(46.6456, 7.6543, 8f)
        waitForMapAt("46.6456° N, 7.6543° E", "the exact place")
        assertNear(13.0, phone.zoom(), 0.06)
        // When Android has ended the app in the background, its return is no launch.
        phone.fingers({ 200 + 60 * it to phone.freeMap })
        phone.rest()
        val view = phone.coordinates
        phone.page("window.before = 'the same page'")
        scenario.recreate()
        waitUntil("a new page") { phone.page("window.before === undefined") == true && phone.coordinates == view }
        waitForState("ready")
        phone.rest()
        assertEquals(view, phone.coordinates)
    }

    /** E06-REQ-28, E06-REQ-29, E06-REQ-30 */
    @Test
    fun startAtMyLocationAsksWhenItIsChosen() {
        val note = "document.querySelector('[data-opens=startAt]').textContent.includes('Location access is off: the map opens at the last view.')"
        launchMap()
        openSettings()
        open("startAt", "Start at")
        phone.picture("location-start-at")
        phone.tapOn("dialog .row:nth-child(2)")
        choose("deny_button")
        waitForFront("Settings")
        assertEquals("My location", value("startAt"))
        assertEquals(true, phone.page(note))
        phone.picture("location-note")

        scenario.close()
        launch()
        Thread.sleep(3000)
        assertEquals(listOf(false, "idle", null), listOf(isAsked, state, notice))

        openSettings()
        assertEquals(true, phone.page(note))
        leave()
        allowPrecise()
        comeBack()
        waitUntil("the note to go", 10) { phone.page(note) == false }
        assertEquals("My location", value("startAt"))
    }

    /** E06-REQ-18, E06-REQ-02, INV-6 */
    @Test
    fun aScreenReaderHasTimeForTheNotice() {
        switchLocation(false)
        val automation = instrumentation.uiAutomation
        automation.serviceInfo =
            automation.serviceInfo.apply { flags = flags or AccessibilityServiceInfo.FLAG_REQUEST_TOUCH_EXPLORATION_MODE }
        try {
            launchMap()
            phone.startScreenReader()
            waitUntil("the page to know the reader", 10) { phone.page("window.sunshineWindow.isReadAloud") == true }
            phone.pick("My location")
            waitUntil("the notice to be heard", 10) { phone.hears("Location is switched off.") }
            Thread.sleep(12_000)
            assertTrue("It stays", phone.hears("Location is switched off."))
            phone.pick("Settings")
            waitUntil("the notice to go", 10) { notice == null }
        } finally {
            automation.serviceInfo =
                automation.serviceInfo.apply { flags = flags and AccessibilityServiceInfo.FLAG_REQUEST_TOUCH_EXPLORATION_MODE.inv() }
        }
    }

    private companion object {
        const val APP = "com.sunshine.app"
        const val APPROXIMATE = "Approximate location only. Allow precise location for your exact position."
    }
}
