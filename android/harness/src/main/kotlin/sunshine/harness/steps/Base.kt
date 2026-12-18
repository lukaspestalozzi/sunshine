package sunshine.harness.steps

import android.content.Context
import androidx.compose.ui.semantics.SemanticsNode
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.semantics.getOrNull
import sunshine.harness.geo.NamedPositions
import sunshine.harness.run.DateTime
import sunshine.harness.run.InstantSpec
import sunshine.harness.run.Registry
import sunshine.harness.run.StepContext
import sunshine.harness.run.Target
import sunshine.harness.run.TextTolerance
import sunshine.harness.ui.Node
import sunshine.harness.world.RequestChecks

/**
 * The base steps (package 02): the clock (1, 3, 4), the launch and the close (51, 52, 54), a tap
 * (79) and the two element checks that every scenario needs (100, 102). Checks read the tree at
 * idle and never wait (STEPS.md 5.2).
 */
fun baseSteps(r: Registry) = BaseSteps.register(r)

private object BaseSteps {
    fun register(r: Registry) {
        // 1 `the current time is {datetime}`: sets S and the scenario's start, before the first launch.
        r.step(1) {
            val at = param<DateTime>(0)
            try {
                world.clock.setStart(at)
            } catch (e: IllegalStateException) {
                fail(e.message ?: e.toString())
            } catch (e: IllegalArgumentException) {
                fail(e.message ?: e.toString())
            }
        }

        // 3 `{duration} pass/passes`: advances S (5.4).
        r.step(3) { advance(param<Long>(0)) }

        // 4 `the clock reaches {instant}`.
        r.step(4) { clockReaches(this) }

        // 51 `the app is launched` (σ).
        r.step(51) { launch(this) }

        // 52 `the app is launched showing {position} at map zoom {zoom}` (σ): the last view, then 51.
        r.step(52) {
            storeLastView(this, arg(0).text, arg(1).text)
            launch(this)
        }

        // 54 `the app is closed`: removed from the recent apps; the next start is a launch.
        r.step(54) {
            if (!device.process.running) fail("the app is not running, so it cannot be closed")
            run.appCode { device.process.close() }
        }

        // 79 `the user taps {target}( in {target})` (σ for #location-button and a search result).
        r.step(79) {
            val target = param<Target>(0)
            val within = if (has(1)) param<Target>(1) else null
            val node = run.find.resolve(target, within)
            settle = settles(node)
            run.find.tap(node)
        }

        // 100 `{target} is( not) shown`.
        r.step(100) {
            val target = param<Target>(0)
            val not = opt(0)
            val node = run.find.oneOrNull(target)
            val shown = node != null && !hiddenWithAncestors(node)
            if (not && shown) fail("$target is shown, expected it not to be (at ${node!!.describeBounds()})")
            if (!not &&
                !shown
            ) {
                fail(
                    if (node ==
                        null
                    ) {
                        "$target is not on the screen, expected it to be shown"
                    } else {
                        "$target is hidden, expected it to be shown"
                    }
                )
            }
        }

        // 102 `{target} shows {text}( {text-tolerance})`.
        r.step(102) {
            val node = run.find.one(param<Target>(0))
            // `<version>` and the like stand for their values (STEPS.md 3.2).
            val written = param<String>(1)
            val expected = if (RequestChecks.KNOWN_PLACEHOLDERS.any { it in written }) {
                RequestChecks.substitute(written, RequestChecks.placeholders(device.process.app))
            } else {
                written
            }
            val tolerance = if (has(2)) param<TextTolerance>(2) else null
            val actual = node.visibleText()
            val equal = if (tolerance == null) actual == expected else TextCompare.equalWithin(expected, actual, tolerance)
            if (!equal) fail("${param<Target>(0)} shows `$actual`, expected `$expected`${tolerance?.let { " ${arg(2).text}" } ?: ""}")
        }
    }

    private fun launch(c: StepContext) {
        val process = c.device.process
        // A new process reads the device's zone (CLOCK-1); a return to a running app does not.
        if (!process.running) c.world.clock.s.refreshZone()
        c.world.clock.launched = true
        c.run.appCode { process.launch() }
    }

    private fun clockReaches(c: StepContext) {
        val instant = c.param<InstantSpec>(0)
        val clock = c.world.clock
        var target = clock.resolve(instant, c.world.log)
        if (target == null) {
            // `{duration} after {request}` before the request is sent: S first advances until it is, for at most 1 h.
            val limit = clock.s.nowMs() + HOUR_MS
            while (target == null) {
                val now = clock.s.nowMs()
                if (now >= limit) {
                    val text = c.arg(0).text
                    c.fail("${text.substringAfter(" after ")} was not sent within 1 h of S, so S cannot reach $text")
                }
                val next = clock.s.nextDueMs()?.takeIf { it in (now + 1)..limit } ?: limit
                c.run.advanceTo(next)
                target = clock.resolve(instant, c.world.log)
            }
        }
        val now = clock.s.nowMs()
        if (target <
            now
        ) {
            c.fail(
                "S is already past ${c.arg(
                    0
                ).text}: S is ${now - clock.startMs} ms after the start, the instant ${target - clock.startMs} ms"
            )
        }
        c.run.advanceTo(target)
    }

    /** σ for `#location-button` and a search result or a part of it (step 79's S column). */
    private fun settles(node: Node): Boolean {
        var n: SemanticsNode? = node.sn
        while (n != null) {
            val id = n.config.getOrNull(SemanticsProperties.TestTag)
            if (id == "location-button" || (id != null && SEARCH_RESULT.matches(id))) return true
            n = n.parent
        }
        return false
    }

    private fun hiddenWithAncestors(node: Node): Boolean {
        if (node.hidden) return true
        var n = node.sn.parent
        while (n != null) {
            val c = n.config
            @Suppress("DEPRECATION")
            if (c.contains(SemanticsProperties.HideFromAccessibility) ||
                c.contains(SemanticsProperties.InvisibleToUser)
            ) {
                return true
            }
            n = n.parent
        }
        return false
    }

    /**
     * Step 52's last view, stored in the app's own format before the launch (STEPS.md 4.5, design
     * D6: the one use of the app's format): the row `Last view` of step 33 with the position and
     * zoom as written, through `SettingsFormat.toEntries` and `SettingsFormat.write` into the
     * preferences file that holds the last view (`SettingsFormat.preferencesOf`). `Start at` must be
     * `Last view` (VIEW-9): a stored other value fails.
     */
    private fun storeLastView(c: StepContext, position: String, zoom: String) {
        if (c.device.process.running) c.fail("the last view can be stored only while the app is not running")
        val format = AppFormat.settings()
        val rows = mapOf("Last view" to "$position at map zoom $zoom")
        val names: (String) -> Pair<Double, Double>? = { name -> NamedPositions.byName[name]?.let { it.lat to it.lon } }
        val entries = format.toEntries(rows, names)
        val app = c.device.process.app
        val startAt = app.getSharedPreferences(format.preferencesName, Context.MODE_PRIVATE).all["start_at"]
        if (startAt != null && startAt != "last-view") c.fail("`Start at` is stored as `$startAt`, and step 52 needs `Last view` (VIEW-9)")
        format.commit(app, entries)?.let { c.fail("the preferences `$it` were not written") }
    }

    private val SEARCH_RESULT = Regex("^search-result-\\d+(-.+)?$")
    private const val HOUR_MS = 3_600_000L
}

/**
 * Comparing a visible text with a `{text-tolerance}` (STEPS.md 3.2, step 102): each `HH:mm` time,
 * or each number, may differ by that much, and all else is equal. Times are compared around the
 * clock (23:59 and 00:01 are 2 min apart).
 */
object TextCompare {
    private val TIME = Regex("\\d{1,2}:\\d{2}")
    private val NUMBER = Regex("[-−]?\\d+(?:\\.\\d+)?")

    fun equalWithin(expected: String, actual: String, tolerance: TextTolerance): Boolean {
        val pattern = if (tolerance.kind == TextTolerance.Kind.TIME_MIN) TIME else NUMBER
        val e = split(expected, pattern)
        val a = split(actual, pattern)
        if (e.first != a.first || e.second.size != a.second.size) return false
        return e.second.zip(a.second).all { (x, y) -> within(x, y, tolerance) }
    }

    /** The text with each token replaced by a mark, and the tokens. */
    private fun split(text: String, pattern: Regex): Pair<String, List<String>> =
        pattern.replace(text, "\u0000") to pattern.findAll(text).map { it.value }.toList()

    private fun within(expected: String, actual: String, tolerance: TextTolerance): Boolean = when (tolerance.kind) {
        TextTolerance.Kind.TIME_MIN -> {
            val d = Math.floorMod(minutes(actual) - minutes(expected), 1440)
            minOf(d, 1440 - d) <= tolerance.value
        }

        TextTolerance.Kind.NUMBER -> kotlin.math.abs(number(actual) - number(expected)) <= tolerance.value + 1e-9

        TextTolerance.Kind.NUMBER_PERCENT -> kotlin.math.abs(number(actual) - number(expected)) <=
            kotlin.math.abs(number(expected)) * tolerance.value / 100 + 1e-9
    }

    private fun minutes(t: String): Int = t.split(':').let { it[0].toInt() * 60 + it[1].toInt() }

    private fun number(n: String): Double = n.replace('−', '-').toDouble()
}

/**
 * The app's own storage format (design D4.6), which steps 33 and 52 write (STEPS.md 4.5): package 04
 * writes `sunshine.app.data.SettingsFormat` in the same wave as this harness, so it is reached by
 * its signature: `toEntries(rows: Map<String, String>, position: (String) -> Pair<Double, Double>?)`,
 * `write(editor, entries)`, `preferencesOf(key)` and the constants `PREFERENCES` and `FILES`. A
 * missing or changed signature fails the step with what was expected.
 */
object AppFormat {
    class Settings internal constructor(private val instance: Any, private val type: Class<*>) {
        /** The preferences file of the settings: the one step 52 reads `Start at` from. */
        val preferencesName: String get() = type.getField("PREFERENCES").get(null) as? String ?: "settings"

        /** Every preferences file that the app stores values in (step 34 makes each unreadable). */
        @Suppress("UNCHECKED_CAST")
        val files: List<String> get() = invoke("getFILES", emptyArray()) as List<String>

        /** The preferences file that holds [key]. */
        fun preferencesOf(key: String): String = invoke("preferencesOf", arrayOf(String::class.java), key) as String

        /**
         * Writes [entries] into the app's preferences files, each into the file that holds its key,
         * one commit a file. Returns the name of a file that was not written, else null.
         */
        fun commit(app: Context, entries: Map<String, Any?>): String? {
            for ((name, part) in entries.entries.groupBy({ preferencesOf(it.key) }, { it.key to it.value })) {
                val editor = app.getSharedPreferences(name, Context.MODE_PRIVATE).edit()
                if (!write(editor, part.toMap()).commit()) return name
            }
            return null
        }

        @Suppress("UNCHECKED_CAST")
        fun toEntries(rows: Map<String, String>, position: (String) -> Pair<Double, Double>?): Map<String, Any> =
            invoke("toEntries", arrayOf(Map::class.java, Function1::class.java), rows, position) as Map<String, Any>

        fun write(editor: android.content.SharedPreferences.Editor, entries: Map<String, Any?>): android.content.SharedPreferences.Editor =
            invoke("write", arrayOf(android.content.SharedPreferences.Editor::class.java, Map::class.java), editor, entries)
                as android.content.SharedPreferences.Editor

        private fun invoke(name: String, types: Array<Class<*>>, vararg args: Any?): Any? {
            val method = try {
                type.getMethod(name, *types)
            } catch (e: NoSuchMethodException) {
                throw IllegalStateException(
                    "sunshine.app.data.SettingsFormat has no $name(${types.joinToString {
                        it.simpleName
                    }}) (design D4.6)"
                )
            }
            return try {
                method.invoke(instance, *args)
            } catch (e: java.lang.reflect.InvocationTargetException) {
                throw e.targetException
            }
        }
    }

    fun settings(): Settings {
        val type = try {
            Class.forName("sunshine.app.data.SettingsFormat")
        } catch (e: ClassNotFoundException) {
            throw sunshine.harness.device.NotYet("sunshine.app.data.SettingsFormat (design D4.6)", "04")
        }
        val instance = type.getField("INSTANCE").get(null)
        return Settings(instance, type)
    }
}
