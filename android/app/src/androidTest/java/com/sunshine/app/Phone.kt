package com.sunshine.app

import android.graphics.Bitmap
import android.graphics.Color
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.os.ParcelFileDescriptor
import android.os.SystemClock
import android.view.InputDevice
import android.view.MotionEvent
import android.view.accessibility.AccessibilityNodeInfo
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.accessibility.AccessibilityNodeInfoCompat
import androidx.test.platform.app.InstrumentationRegistry
import androidx.test.runner.lifecycle.ActivityLifecycleMonitorRegistry
import androidx.test.runner.lifecycle.Stage
import java.io.File
import java.util.concurrent.CompletableFuture
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import java.util.concurrent.TimeoutException
import kotlin.math.asinh
import kotlin.math.roundToLong
import kotlin.math.tan
import org.json.JSONObject
import org.json.JSONTokener

/** The app on the simulated phone, as a user and as the page see it. All lengths are in pt. */
class Phone {
    private val instrumentation = InstrumentationRegistry.getInstrumentation()
    private val automation = instrumentation.uiAutomation

    val density: Float
        get() = instrumentation.targetContext.resources.displayMetrics.density

    /**
     * Does something with the app's screen when the app has nothing else to do, at the latest after 2 s.
     * `ActivityScenario.onActivity` waits without a limit, and a slow phone never comes to rest while the location button pulses.
     */
    private fun onScreen(what: (MainActivity) -> Unit) {
        val rest = CountDownLatch(1)
        instrumentation.waitForIdle(rest::countDown)
        rest.await(2, TimeUnit.SECONDS)
        instrumentation.runOnMainSync {
            val screens = ActivityLifecycleMonitorRegistry.getInstance()
            what(LIVING.flatMap(screens::getActivitiesInStage).filterIsInstance<MainActivity>().first())
        }
    }

    /** The value of a JavaScript expression in the page, or null. A page that is just being replaced never answers. */
    fun page(expression: String): Any? {
        val value = CompletableFuture<String>()
        onScreen { it.web!!.evaluateJavascript(expression, value::complete) }
        val json = try { value.get(10, TimeUnit.SECONDS) } catch (_: TimeoutException) { return null }
        return JSONTokener(json).nextValue().takeIf { it != JSONObject.NULL }
    }

    fun load(address: String) = onScreen { it.web!!.loadUrl(address) }

    /** The height of the system's status bar. The simulated phone with Android 17 has none. */
    val statusBar: Double
        get() {
            var top = 0
            onScreen {
                top = ViewCompat.getRootWindowInsets(it.window.decorView)!!.getInsets(WindowInsetsCompat.Type.statusBars()).top
            }
            return top / density.toDouble()
        }

    val coordinates: String
        get() = page("document.querySelector('.coordinates')?.textContent") as? String ?: ""

    val latitude: Double
        get() = coordinates.split(' ')[0].dropLast(1).toDouble()

    val longitude: Double
        get() = coordinates.split(' ')[2].dropLast(1).toDouble()

    /** What a screen reader hears of the height, such as `Altitude 1446 m`. */
    val altitude: String
        get() = page("document.querySelector('.altitude')?.textContent") as? String ?: ""

    /** A height in the window where a finger meets nothing but the map: below the crosshair and above the panel. */
    val freeMap: Double
        get() = height * 0.5

    fun text(selector: String): String? = page("document.querySelector('$selector')?.textContent") as? String

    val longestPause: Int
        get() = (page("document.querySelector('.pause').innerText") as String).filter(Char::isDigit).toInt()

    /** What a line of the debug box says, such as `Sun periods`. */
    fun debugValue(name: String): String? =
        page("[...document.querySelectorAll('.debug > *')].find((line) => line.firstElementChild.textContent === '$name')?.lastElementChild.textContent") as? String

    /** The numbers of `network`, `storage` and so on in the debug box: the tiles of the height, and those of the horizon. */
    fun debugCounts(name: String): List<Int> = debugValue(name)!!.trim().split(Regex(" +")).map(String::toInt)

    /** `left`, `top`, `width` and so on of the box around an element, in the window. */
    fun box(selector: String, side: String): Double =
        (page("document.querySelector('$selector').getBoundingClientRect().$side") as Number).toDouble()

    val width: Double
        get() = (page("innerWidth") as Number).toDouble()

    val height: Double
        get() = (page("innerHeight") as Number).toDouble()

    /** Moves fingers on the screen: `paths[i](t)` is the place of finger i in the window at t from 0 to 1. */
    fun fingers(vararg paths: (Double) -> Pair<Double, Double>, ms: Long = 300, waits: Boolean = true) {
        val down = SystemClock.uptimeMillis()
        fun send(action: Int, count: Int, t: Double) {
            val properties =
                Array(count) { i ->
                    MotionEvent.PointerProperties().apply {
                        id = i
                        toolType = MotionEvent.TOOL_TYPE_FINGER
                    }
                }
            val places =
                Array(count) { i ->
                    val (x, y) = paths[i](t)
                    MotionEvent.PointerCoords().apply {
                        this.x = (x * density).toFloat()
                        this.y = (y * density).toFloat()
                        pressure = 1f
                        size = 1f
                    }
                }
            val event =
                MotionEvent.obtain(
                    down, SystemClock.uptimeMillis(), action, count, properties, places,
                    0, 0, 1f, 1f, 0, 0, InputDevice.SOURCE_TOUCHSCREEN, 0,
                )
            // The simulated phone can stand still for 3 s. Were the app waited for in the middle of a tap, the finger would
            // lift so late that the tap is a long press.
            automation.injectInputEvent(event, ms > 0 || waits && action == MotionEvent.ACTION_UP)
            event.recycle()
        }
        fun second(action: Int) = action or (1 shl MotionEvent.ACTION_POINTER_INDEX_SHIFT)

        send(MotionEvent.ACTION_DOWN, 1, 0.0)
        if (paths.size == 2) send(second(MotionEvent.ACTION_POINTER_DOWN), 2, 0.0)
        while (ms > 0) {
            // From two places less than 20 ms apart, Android guesses where the finger is by now. The simulated phone
            // stalls between two steps now and then, and the guess goes far beyond the finger's way.
            Thread.sleep(25)
            val t = minOf(1.0, (SystemClock.uptimeMillis() - down) / ms.toDouble())
            send(MotionEvent.ACTION_MOVE, paths.size, t)
            if (t == 1.0) break
        }
        if (ms > 0) {
            // The fingers rest before they lift, so that nothing glides on.
            Thread.sleep(100)
            send(MotionEvent.ACTION_MOVE, paths.size, 1.0)
        }
        if (paths.size == 2) send(second(MotionEvent.ACTION_POINTER_UP), 2, 1.0)
        send(MotionEvent.ACTION_UP, 1, 1.0)
    }

    fun tap(x: Double, y: Double) {
        quiet()
        touch(x, y)
    }

    /** Were the app waited for between the two, they would be single taps on a slow phone. */
    fun doubleTap(x: Double, y: Double) {
        quiet()
        touch(x, y, waits = false)
        Thread.sleep(80)
        touch(x, y)
    }

    private fun touch(x: Double, y: Double, waits: Boolean = true) = fingers({ x to y }, ms = 0, waits = waits)

    /**
     * Waits until the app has answered at once for a second. At its first drawing, the simulated phone stands still for 2 to
     * 3 s. When that begins between the two events of a tap, the tap is a long press.
     */
    private fun quiet() {
        var answers = 0
        waitUntil("the app to stand still no more") {
            Thread.sleep(100)
            val asked = SystemClock.uptimeMillis()
            InstrumentationRegistry.getInstrumentation().runOnMainSync {}
            answers = if (SystemClock.uptimeMillis() - asked < 100) answers + 1 else 0
            answers == 10
        }
    }

    /** Taps on the middle of an element, or of its first line. */
    fun tapOn(selector: String) {
        fun middle(from: String, to: String) =
            (page("{ const box = document.querySelector('$selector').getClientRects()[0]; (box.$from + box.$to) / 2 }") as Number).toDouble()
        tap(middle("left", "right"), middle("top", "bottom"))
    }

    /** Brings a position under the crosshair, to within a metre, and the map to zoom 17. From the first view. */
    fun goTo(lat: Double, lon: Double) {
        fun point(lat: Double, lon: Double, zoom: Int): Pair<Double, Double> {
            val world = 512.0 * (1 shl zoom)
            return (lon + 180) / 360 * world to (1 - asinh(tan(Math.toRadians(lat))) / Math.PI) / 2 * world
        }
        fun drag(x: Long, y: Long) {
            fun send(type: String, dx: Long, dy: Long) =
                page(
                    "document.querySelector('.map').dispatchEvent(new PointerEvent('$type', " +
                        "{ pointerId: 100, pointerType: 'touch', clientX: ${200 - dx}, clientY: ${400 - dy} }))",
                )
            send("pointerdown", 0, 0)
            send("pointermove", x, y)
            Thread.sleep(200)
            send("pointerup", x, y)
        }
        val (from, to) = point(46.8182, 8.2275, 10) to point(lat, lon, 10)
        val (x, y) = to.first - from.first to to.second - from.second
        drag(x.roundToLong(), y.roundToLong())
        repeat(7) { page("document.querySelector('.map').dispatchEvent(new KeyboardEvent('keydown', { key: '+' }))") }
        rest()
        drag(((x - x.roundToLong()) * 128).roundToLong(), ((y - y.roundToLong()) * 128).roundToLong())
        rest()
    }

    /** The map rests at the latest 300 ms after a gesture; a tap waits 300 ms for a second one. */
    fun rest() = Thread.sleep(1000)

    /** The map zoom, from the way that the coordinates go when a finger moves the map by 100 pt. */
    fun zoom(): Double {
        val before = longitude
        val y = freeMap
        fingers({ width / 2 + 50 - 100 * it to y })
        rest()
        val levels = Math.log(100 * 360 / (512 * (longitude - before))) / Math.log(2.0)
        fingers({ width / 2 - 50 + 100 * it to y })
        rest()
        return levels
    }

    /** What the screen shows. The simulated phones for tests draw only when they are told to. */
    fun picture(name: String? = null): Bitmap {
        val picture = automation.takeScreenshot()
        if (name != null) result("$name.png")?.outputStream()?.use { picture.compress(Bitmap.CompressFormat.PNG, 100, it) }
        return picture
    }

    fun colourAt(picture: Bitmap, x: Double, y: Double): List<Int> {
        val pixel = picture.copy(Bitmap.Config.ARGB_8888, false).getPixel((x * density).toInt(), (y * density).toInt())
        return listOf(Color.red(pixel), Color.green(pixel), Color.blue(pixel))
    }

    /** Whether the app has been read once since its page is there. */
    private var isRead = false

    /**
     * A screen reader that runs from the start reads the page as soon as it is there. Web view 149 keeps its list of what has
     * controls inside up to date only from the first reading on: whoever reads for the first time after a page was opened finds
     * some boxes empty, and they stay empty. A test calls this right after each launch, before it opens anything.
     */
    fun startScreenReader() {
        waitUntil("the page for a screen reader") {
            find(automation.rootInActiveWindow) { it.className == "android.webkit.WebView" && it.childCount > 0 } != null
        }
        isRead = true
        heard()
    }

    /** Where a screen reader begins to read. */
    private val screen: AccessibilityNodeInfo?
        get() {
            check(isRead) { "The test must call startScreenReader() right after the launch" }
            return automation.rootInActiveWindow
        }

    /** Does what a screen reader does when its user picks the control with this name. */
    fun pick(name: String) = orSayWhatThereIs {
        waitUntil("the control $name to be picked") {
            // A control that is gone by now says no.
            find(screen, name)?.performAction(AccessibilityNodeInfo.ACTION_CLICK) == true
        }
    }

    /** What a screen reader finds on the screen, in its order. */
    fun heard(): List<String> {
        val all = mutableListOf<String>()
        find(screen) { node ->
            all += listOfNotNull(node.text, node.contentDescription).map(CharSequence::toString)
            false
        }
        return all
    }

    private fun <T> orSayWhatThereIs(wait: () -> T): T =
        try {
            wait()
        } catch (error: AssertionError) {
            throw AssertionError("${error.message}. There is only ${everything()}", error)
        }

    /** What there is for a screen reader, with what decides whether it is found. A child can be announced and not be there. */
    private fun everything(node: AccessibilityNodeInfo? = screen): List<String> {
        if (node == null || !node.refresh()) return listOf("nothing")
        val itself = "${node.className} ${said(node)}${if (node.isVisibleToUser) "" else " hidden"} (${node.childCount})"
        return listOf(itself) + (0 until node.childCount).flatMap { everything(node.getChild(it)) }
    }

    /** Whether a switch with this name is on, for a screen reader. Null when it finds none. */
    fun isChecked(name: String): Boolean? =
        find(screen) { it.isCheckable && (it.text?.toString() == name || it.contentDescription?.toString() == name) }
            // The web view of Android 17 knows `isChecked` only as its older form.
            ?.let { AccessibilityNodeInfoCompat.wrap(it).checked == AccessibilityNodeInfoCompat.CHECKED_STATE_TRUE }

    /**
     * Does what a screen reader does when its user swipes up or down on the slider with this value. Gives back what the reader
     * says of it.
     */
    fun adjustSlider(value: String, action: Int): String {
        val slider = orSayWhatThereIs {
            waitFor("the slider at $value") {
                find(screen) {
                    it.className == "android.widget.SeekBar" && it.isVisibleToUser && value in said(it)
                }
            }
        }
        val says = said(slider)
        waitUntil("the slider to move ($says)", 10) { slider.performAction(action) }
        return says
    }

    /** Web view 124 has a slider's name in the text. Coming ones have it in a field that the phones know since Android 16. */
    private fun said(node: AccessibilityNodeInfo) =
        AccessibilityNodeInfoCompat.wrap(node)
            .run { listOfNotNull(supplementalDescription, text, contentDescription, hintText, stateDescription) }
            .joinToString()

    private fun find(node: AccessibilityNodeInfo?, name: String): AccessibilityNodeInfo? =
        find(node) { it.isClickable && (it.text?.toString() == name || it.contentDescription?.toString() == name) }

    /** Presses a button of the phone's own dialogs, which writes its text in capitals. */
    fun press(name: String) {
        waitUntil("the button $name to be pressed") {
            find(automation.rootInActiveWindow) { it.isClickable && name.equals(it.text?.toString(), ignoreCase = true) }
                ?.performAction(AccessibilityNodeInfo.ACTION_CLICK) == true
        }
    }

    /** The phone remembers what it has read of the screen, also what is gone since. Hence each part is read again. */
    private fun find(node: AccessibilityNodeInfo?, matches: (AccessibilityNodeInfo) -> Boolean): AccessibilityNodeInfo? {
        if (node == null || !node.refresh()) return null
        if (matches(node)) return node
        return (0 until node.childCount).firstNotNullOfOrNull { find(node.getChild(it), matches) }
    }

    /** Whether a screen reader finds this text as one piece. */
    fun hears(text: String) = hears(Regex.fromLiteral(text))

    fun hears(text: Regex) = find(screen) { text.matches(it.text ?: "") } != null

    companion object {
        private val LIVING = listOf(Stage.RESUMED, Stage.PAUSED, Stage.STARTED, Stage.STOPPED, Stage.CREATED)

        private val results: String?
            get() = InstrumentationRegistry.getArguments().getString("additionalTestOutputDir")

        /** A file that Gradle takes off the phone after the tests. */
        private fun result(name: String): File? = results?.let { File(it, name) }

        fun report(line: String) {
            println(line)
            result("report.txt")?.appendText("$line\n")
        }

        /**
         * When Android forgets the app before each test (`clearPackageData`), it also deletes the folder of the files. So it
         * is made before a test, and after it the files go to a place where they stay. The build takes them from there.
         */
        fun makeResults() {
            shell("mkdir -p ${results ?: return}")
            // The next lines go to the end of those before.
            shell("cp $KEPT/report.txt $results")
        }

        fun keepResults() {
            shell("mkdir -p $KEPT")
            shell("cp -r ${results ?: return}/. $KEPT")
        }

        private const val KEPT = "/data/local/tmp/results"

        /** What a command says that runs with the rights of `adb shell`. */
        fun shell(command: String): String {
            val out = InstrumentationRegistry.getInstrumentation().uiAutomation.executeShellCommand(command)
            return ParcelFileDescriptor.AutoCloseInputStream(out).use { it.readBytes().decodeToString() }
        }

        /** Switches the phone's networks off, as in flight mode. The tests' tile server can still be reached. */
        fun disconnect() = switchNetworks("disable", isThere = false)

        fun connect() = switchNetworks("enable", isThere = true)

        private fun switchNetworks(how: String, isThere: Boolean) {
            // In this order the phone doesn't change to its mobile network on the way.
            for (network in if (isThere) listOf("wifi", "data") else listOf("data", "wifi")) shell("svc $network $how")
            val networks = InstrumentationRegistry.getInstrumentation().targetContext.getSystemService(ConnectivityManager::class.java)
            waitUntil("the network to be ${how}d", 90) {
                val capabilities = networks.getNetworkCapabilities(networks.activeNetwork)
                (capabilities?.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED) == true) == isThere
            }
        }

        fun turn(rotation: Int) = check(InstrumentationRegistry.getInstrumentation().uiAutomation.setRotation(rotation))

        fun <T : Any> waitFor(what: String, seconds: Int = 60, find: () -> T?): T {
            val end = SystemClock.uptimeMillis() + seconds * 1000
            while (SystemClock.uptimeMillis() < end) {
                find()?.let { return it }
                Thread.sleep(100)
            }
            throw AssertionError("Still waiting for $what")
        }

        fun waitUntil(what: String, seconds: Int = 60, condition: () -> Boolean) {
            waitFor(what, seconds) { true.takeIf { condition() } }
        }
    }
}
