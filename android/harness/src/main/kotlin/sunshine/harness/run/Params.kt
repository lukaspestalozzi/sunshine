package sunshine.harness.run

import java.time.LocalDate
import java.time.LocalTime
import java.time.ZoneId
import java.time.ZoneOffset
import sunshine.harness.geo.NamedPositions
import sunshine.harness.geo.Position
import sunshine.harness.geo.TileKeyH

/**
 * The parameters of `openspec/STEPS.md` sections 3.2 to 3.8, read from the texts that the shared
 * matcher captured (design D6.2). The shared tool has already checked each text against its type;
 * these readers turn it into a value and fail with the type and the text on anything else, never
 * guessing. Trust-critical (QA-8): every step definition reads its parameters here.
 *
 * Values that depend on the scenario (a wall-clock time on the selected date, an instant after a
 * request, a point on the screen) are read into descriptions that the definitions resolve
 * against the world and the app.
 */
object Params {
    /** The servers of SRC-1 (3.2 `{server}`). */
    val SERVERS = listOf("tile.opentopomap.org", "tiles.mapterhorn.com", "photon.komoot.io")

    /** A parameter that cannot be read as its type. */
    class BadParameter(type: String, text: String, why: String = "") :
        IllegalArgumentException("cannot read `$text` as {$type}${if (why.isEmpty()) "" else ": $why"}")

    /** Reads a captured parameter by its type into its value. */
    fun read(arg: Arg): Any = when (arg.type) {
        "text", "label" -> text(arg.text)
        "target" -> target(arg.text)
        "position" -> position(arg.text)
        "n", "zoom" -> number(arg.text)
        "distance", "height" -> metres(arg.text)
        "angle" -> angle(arg.text)
        "duration" -> durationMs(arg.text)
        "date" -> date(arg.text)
        "time" -> time(arg.text)
        "clock" -> clock(arg.text)
        "datetime" -> dateTime(arg.text)
        "instant" -> instant(arg.text)
        "zone" -> zone(arg.text)
        "server" -> server(arg.text)
        "key" -> key(arg.text)
        "zooms" -> zooms(arg.text)
        "sets" -> sets(arg.text)
        "colour" -> colour(arg.text)
        "tolerance" -> tolerance(arg.text)
        "text-list" -> textList(arg.text)
        "target-list" -> targetList(arg.text)
        "point" -> point(arg.text)
        "requests" -> requests(arg.text)
        "request-kind" -> requestKind(arg.text)
        "request" -> request(arg.text)
        "count" -> count(arg.text)
        "dir" -> enumOf<Dir>(arg)
        "side" -> enumOf<Side>(arg)
        "state" -> enumOf<StateWord>(arg)
        "access" -> enumOf<AccessWord>(arg)
        "answer" -> enumOf<AnswerWord>(arg)
        "accuracy" -> accuracy(arg.text)
        "setting" -> enumOf<DeviceSetting>(arg)
        "insets" -> insets(arg.text)
        "defect" -> defect(arg.text)
        "stored" -> enumOf<StoredWord>(arg)
        "settings-page" -> enumOf<SettingsPage>(arg)
        "text-tolerance" -> textTolerance(arg.text)
        "identity" -> enumOf<Identity>(arg)
        "bound" -> enumOf<Bound>(arg)
        "role" -> enumOf<RoleWord>(arg)
        "work" -> work(arg.text)
        "computation" -> computation(arg.text)
        "kept" -> enumOf<Kept>(arg)
        "region-state" -> regionState(arg.text)
        else -> throw BadParameter(arg.type, arg.text, "no reader for this type")
    }

    // --- 3.2 ---------------------------------------------------------------------------------

    /** `{text}`, `{label}`: the characters inside the backticks, exactly (no unescaping: Gherkin's `\|` is a cell's). */
    fun text(s: String): String {
        if (s.length < 3 || !s.startsWith('`') || !s.endsWith('`') || s.substring(1, s.length - 1).contains('`')) {
            throw BadParameter("text", s, "a text is written in one pair of backticks")
        }
        return s.substring(1, s.length - 1)
    }

    /** `{target}`: `#` and a test id, or a visible text (3.2, 3.4). */
    fun target(s: String): Target {
        val inner = text(s)
        return if (inner.startsWith("#")) Target.Id(inner.substring(1)) else Target.Text(inner)
    }

    /** `{n}`: a decimal number with a dot, negative with `-` or `−`. */
    fun number(s: String): Double {
        if (!Regex("[-−]?\\d+(\\.\\d+)?").matches(s)) throw BadParameter("n", s)
        return s.replace('−', '-').toDouble()
    }

    /** A whole `{n}` (where a step says whole). */
    fun whole(s: String): Int {
        if (!Regex("[-−]?\\d+").matches(s)) throw BadParameter("n", s, "a whole number")
        return s.replace('−', '-').toInt()
    }

    /** `{distance}`, `{height}`: in metres. */
    fun metres(s: String): Double {
        val m = Regex("([-−]?\\d+(?:\\.\\d+)?) (m|km)").matchEntire(s) ?: throw BadParameter("distance", s)
        val v = number(m.groupValues[1])
        return if (m.groupValues[2] == "km") v * 1000.0 else v
    }

    /** `{angle}`: degrees. */
    fun angle(s: String): Double {
        val m = Regex("([-−]?\\d+(?:\\.\\d+)?)°").matchEntire(s) ?: throw BadParameter("angle", s)
        return number(m.groupValues[1])
    }

    private val DURATION_MS = mapOf(
        "ms" to 1.0,
        "s" to 1_000.0,
        "min" to 60_000.0,
        "h" to 3_600_000.0,
        "day" to 86_400_000.0,
        "days" to 86_400_000.0
    )

    /** `{duration}`: in ms of S, which must be whole: S moves by whole milliseconds. */
    fun durationMs(s: String): Long {
        val m = Regex("(\\d+(?:\\.\\d+)?) (ms|s|min|h|day|days)").matchEntire(s) ?: throw BadParameter("duration", s)
        val ms = java.math.BigDecimal(m.groupValues[1]).multiply(java.math.BigDecimal(DURATION_MS.getValue(m.groupValues[2])))
        return try {
            ms.longValueExact()
        } catch (_: ArithmeticException) {
            try {
                ms.stripTrailingZeros().longValueExact()
            } catch (_: ArithmeticException) {
                throw BadParameter("duration", s, "not a whole number of milliseconds")
            }
        }
    }

    /** `{date}`: `YYYY-MM-DD`. */
    fun date(s: String): LocalDate {
        if (!Regex("\\d{4}-\\d{2}-\\d{2}").matches(s)) throw BadParameter("date", s)
        return try {
            LocalDate.parse(s)
        } catch (e: java.time.DateTimeException) {
            throw BadParameter("date", s, e.message ?: "")
        }
    }

    /** `{time}`: `HH:MM` or `HH:MM:SS`, optionally with the UTC offset as INFO-4 writes it. */
    fun time(s: String): WallTime {
        val m = Regex("([01]\\d|2[0-3]):([0-5]\\d)(?::([0-5]\\d))?(?: UTC(?:([+-])(1[0-4]|[0-9])(?::([0-5]\\d))?)?)?").matchEntire(s)
            ?: throw BadParameter("time", s)
        val local = LocalTime.of(m.groupValues[1].toInt(), m.groupValues[2].toInt(), m.groupValues[3].ifEmpty { "0" }.toInt())
        val offset =
            if (!s.contains("UTC")) {
                null
            } else if (m.groupValues[4].isEmpty()) {
                ZoneOffset.UTC
            } else {
                val sign = if (m.groupValues[4] == "-") -1 else 1
                ZoneOffset.ofHoursMinutes(sign * m.groupValues[5].toInt(), sign * m.groupValues[6].ifEmpty { "0" }.toInt())
            }
        return WallTime(local, offset, withSeconds = m.groupValues[3].isNotEmpty())
    }

    /** `{clock}`: `HH:MM`, a reading of the clock dialog. */
    fun clock(s: String): LocalTime {
        val m = Regex("([01]\\d|2[0-3]):([0-5]\\d)").matchEntire(s) ?: throw BadParameter("clock", s)
        return LocalTime.of(m.groupValues[1].toInt(), m.groupValues[2].toInt())
    }

    /** `{datetime}`: `{date} {time}`. */
    fun dateTime(s: String): DateTime {
        val space = s.indexOf(' ')
        if (space < 0) throw BadParameter("datetime", s)
        return DateTime(date(s.substring(0, space)), time(s.substring(space + 1)))
    }

    /** `{instant}`: `{n} s` (elapsed), a `{datetime}`, or `{duration} after {request}`. */
    fun instant(s: String): InstantSpec {
        Regex("([-−]?\\d+(?:\\.\\d+)?) s").matchEntire(s)?.let {
            val ms = java.math.BigDecimal(it.groupValues[1].replace('−', '-')).multiply(java.math.BigDecimal(1000))
            return InstantSpec.Elapsed(
                try {
                    ms.stripTrailingZeros().longValueExact()
                } catch (_: ArithmeticException) {
                    throw BadParameter("instant", s, "not a whole number of milliseconds")
                }
            )
        }
        val after = s.indexOf(" after the ")
        if (after > 0) return InstantSpec.After(durationMs(s.substring(0, after)), request(s.substring(after + " after ".length)))
        return InstantSpec.At(dateTime(s))
    }

    /** `{zone}`: an IANA id in backticks. */
    fun zone(s: String): ZoneId = try {
        ZoneId.of(text(s))
    } catch (e: java.time.DateTimeException) {
        throw BadParameter("zone", s, e.message ?: "")
    }

    /** `{server}`: a host of SRC-1 in backticks. */
    fun server(s: String): String = text(s).also { if (it !in SERVERS) throw BadParameter("server", s, "no server of SRC-1") }

    /** `{key}`: `z/x/y` in backticks. */
    fun key(s: String): TileKeyH {
        val m = Regex("(\\d+)/(\\d+)/(\\d+)").matchEntire(text(s)) ?: throw BadParameter("key", s)
        val (z, x, y) = m.destructured
        val key = TileKeyH(z.toInt(), x.toInt(), y.toInt())
        if (key.z > 24 || key.x >= (1L shl key.z) || key.y >= (1L shl key.z)) throw BadParameter("key", s, "no tile of zoom ${key.z}")
        return key
    }

    /** `{zooms}`: a zoom, `a and b`, or `a to b` (both included). */
    fun zooms(s: String): Set<Int> {
        Regex("(\\d+)").matchEntire(s)?.let { return setOf(it.groupValues[1].toInt()) }
        Regex("(\\d+) and (\\d+)").matchEntire(s)?.let { return setOf(it.groupValues[1].toInt(), it.groupValues[2].toInt()) }
        Regex("(\\d+) to (\\d+)").matchEntire(s)?.let {
            val (a, b) = it.groupValues[1].toInt() to it.groupValues[2].toInt()
            if (a >= b) throw BadParameter("zooms", s, "a to b needs a < b")
            return (a..b).toSet()
        }
        throw BadParameter("zooms", s)
    }

    /** `{sets}`: tile sets of spec/testdata/SETS.md, in backticks, joined by `and`. */
    fun sets(s: String): List<String> = s.split(" and ").map { text(it) }

    /** `{colour}`: `#RRGGBB`, as an RGB int (0xRRGGBB). */
    fun colour(s: String): Int {
        if (!Regex("#[0-9A-F]{6}").matches(s)) throw BadParameter("colour", s)
        return s.substring(1).toInt(16)
    }

    /** `{tolerance}`: `(±{n} {unit})`, `(±{n}°)`, `(±{n})`, `(±{n} %)`, `(±{n} per channel)`. */
    fun tolerance(s: String): Tolerance {
        val m =
            Regex("\\(±(\\d+(?:\\.\\d+)?)(?: (pt|m|ms|s|min|%|per channel)|(°))?\\)").matchEntire(s) ?: throw BadParameter("tolerance", s)
        val unit = m.groupValues[2].ifEmpty { m.groupValues[3] }
        return Tolerance(m.groupValues[1].toDouble(), unit)
    }

    /** Items separated by `, `, the last optionally by ` and ` (3.2). Splits only outside backticks. */
    fun listItems(s: String): List<String> {
        val items = ArrayList<String>()
        var depth = false
        var start = 0
        var i = 0
        while (i < s.length) {
            val c = s[i]
            if (c == '`') depth = !depth
            if (!depth) {
                if (s.startsWith(", ", i)) {
                    items += s.substring(start, i)
                    i += 2
                    start = i
                    continue
                }
                if (s.startsWith(" and ", i)) {
                    items += s.substring(start, i)
                    i += 5
                    start = i
                    continue
                }
            }
            i++
        }
        items += s.substring(start)
        return items
    }

    fun textList(s: String): List<String> = listItems(s).map { text(it) }

    fun targetList(s: String): List<Target> = listItems(s).map { target(it) }

    /** `{position}`: `<lat>° N/S, <lon>° E/W`, or a name of 3.7. */
    fun position(s: String): Position {
        NamedPositions.byName[s]?.let { return it }
        val m = Regex("(\\d+(?:\\.\\d+)?)° ([NS]), (\\d+(?:\\.\\d+)?)° ([EW])").matchEntire(s) ?: throw BadParameter("position", s)
        val lat = m.groupValues[1].toDouble() * if (m.groupValues[2] == "S") -1 else 1
        val lon = m.groupValues[3].toDouble() * if (m.groupValues[4] == "W") -1 else 1
        if (kotlin.math.abs(lat) > 90 || kotlin.math.abs(lon) > 180) throw BadParameter("position", s, "outside the earth's degrees")
        return Position(lat, lon)
    }

    // --- 3.5 {point} ----------------------------------------------------------------------------

    fun point(s: String): PointSpec {
        if (s == "the crosshair") return PointSpec.FromCrosshair(0.0, 0.0)
        Regex("([-−]?\\d+(?:\\.\\d+)?) pt (right of|left of|above|below) the crosshair").matchEntire(s)?.let {
            val d = number(it.groupValues[1])
            return when (it.groupValues[2]) {
                "right of" -> PointSpec.FromCrosshair(d, 0.0)
                "left of" -> PointSpec.FromCrosshair(-d, 0.0)
                "above" -> PointSpec.FromCrosshair(0.0, -d)
                else -> PointSpec.FromCrosshair(0.0, d)
            }
        }
        Regex("\\(([-−]?\\d+(?:\\.\\d+)?), ([-−]?\\d+(?:\\.\\d+)?)\\) pt from the crosshair").matchEntire(s)?.let {
            return PointSpec.FromCrosshair(number(it.groupValues[1]), number(it.groupValues[2]))
        }
        if (s.startsWith("the map position ")) return PointSpec.MapPosition(position(s.removePrefix("the map position ")))
        if (s.startsWith("the time tape at ")) return PointSpec.TapeAt(time(s.removePrefix("the time tape at ")))
        Regex("([-−]?\\d+(?:\\.\\d+)?) pt (left|right) of the time tape's needle").matchEntire(s)?.let {
            val d = number(it.groupValues[1])
            return PointSpec.FromNeedle(if (it.groupValues[2] == "left") -d else d)
        }
        if (s.startsWith("the centre of ")) return PointSpec.CentreOf(target(s.removePrefix("the centre of ")))
        throw BadParameter("point", s)
    }

    // --- 3.6 requests ------------------------------------------------------------------------

    private fun ofZoom(rest: String, type: String, s: String): Set<Int>? = when {
        rest.isEmpty() -> null
        rest.startsWith(" of zoom ") -> zooms(rest.removePrefix(" of zoom "))
        else -> throw BadParameter(type, s)
    }

    /** `{requests}`: the requests that an answer rule applies to. */
    fun requests(s: String): RequestsSpec {
        if (s.startsWith("every request to ")) return RequestsSpec.EveryTo(server(s.removePrefix("every request to ")))
        if (s.startsWith("the next request to ")) return RequestsSpec.NextTo(1, server(s.removePrefix("the next request to ")))
        Regex("the next (\\d+) requests to (.+)").matchEntire(s)?.let {
            return RequestsSpec.NextTo(it.groupValues[1].toInt(), server(it.groupValues[2]))
        }
        Regex("every (map|elevation) tile(.*)").matchEntire(s)?.let {
            return RequestsSpec.EveryTile(tileServer(it.groupValues[1]), ofZoom(it.groupValues[2], "requests", s))
        }
        Regex("the (map|elevation) tile (`.+`)").matchEntire(s)?.let {
            return RequestsSpec.Tile(tileServer(it.groupValues[1]), key(it.groupValues[2]))
        }
        if (s == "every search") return RequestsSpec.EverySearch
        if (s.startsWith("the search for ")) return RequestsSpec.SearchFor(text(s.removePrefix("the search for ")))
        throw BadParameter("requests", s)
    }

    /** `{request-kind}`: what a count counts. */
    fun requestKind(s: String): RequestKind {
        Regex("requests? to (`.+`)").matchEntire(s)?.let { return RequestKind.ToServer(server(it.groupValues[1])) }
        Regex("(map|elevation) tile requests?(.*)").matchEntire(s)?.let {
            return RequestKind.Tiles(tileServer(it.groupValues[1]), ofZoom(it.groupValues[2], "request-kind", s))
        }
        Regex("search requests?").matchEntire(s)?.let { return RequestKind.Searches }
        Regex("requests? for the (map|elevation) tile (`.+`)").matchEntire(s)?.let {
            return RequestKind.ForTile(tileServer(it.groupValues[1]), key(it.groupValues[2]))
        }
        Regex("requests? for the search (`.+`)").matchEntire(s)?.let { return RequestKind.ForSearch(text(it.groupValues[1])) }
        Regex("different (map|elevation) tiles(.*)").matchEntire(s)?.let {
            return RequestKind.DifferentTiles(tileServer(it.groupValues[1]), ofZoom(it.groupValues[2], "request-kind", s))
        }
        throw BadParameter("request-kind", s)
    }

    /** `{request}`: one request, the first or the last of its kind. */
    fun request(s: String): RequestRef {
        val m = Regex("the (first|last) request (.+)").matchEntire(s) ?: throw BadParameter("request", s)
        val first = m.groupValues[1] == "first"
        val rest = m.groupValues[2]
        if (rest.startsWith("to ")) return RequestRef(first, RequestKind.ToServer(server(rest.removePrefix("to "))))
        Regex("for the (map|elevation) tile (`.+`)").matchEntire(rest)?.let {
            return RequestRef(first, RequestKind.ForTile(tileServer(it.groupValues[1]), key(it.groupValues[2])))
        }
        Regex("for the search (`.+`)").matchEntire(rest)?.let { return RequestRef(first, RequestKind.ForSearch(text(it.groupValues[1]))) }
        throw BadParameter("request", s)
    }

    private fun tileServer(kind: String) = if (kind == "map") "tile.opentopomap.org" else "tiles.mapterhorn.com"

    // --- 3.3 enumerations ---------------------------------------------------------------------

    /** `{count}`: `no`, `exactly {n}`, `at most {n}`, `at least {n}` (whole numbers). */
    fun count(s: String): Count {
        if (s == "no") return Count(Count.Kind.EXACTLY, 0)
        val m = Regex("(exactly|at most|at least) (\\d+)").matchEntire(s) ?: throw BadParameter("count", s)
        val kind = when (m.groupValues[1]) {
            "exactly" -> Count.Kind.EXACTLY
            "at most" -> Count.Kind.AT_MOST
            else -> Count.Kind.AT_LEAST
        }
        return Count(kind, m.groupValues[2].toInt())
    }

    /** `{accuracy}`: the accuracy in metres, or null for `without an accuracy`. */
    fun accuracy(s: String): Accuracy {
        if (s == "without an accuracy") return Accuracy(null)
        if (s.startsWith("with an accuracy of ")) return Accuracy(metres(s.removePrefix("with an accuracy of ")))
        throw BadParameter("accuracy", s)
    }

    /** `{insets}`: the four sides in pt; those not written are 0. */
    fun insets(s: String): Insets {
        val sides = HashMap<Char, Double>()
        for (part in s.split(" and ")) {
            val m = Regex("([TBLR]) (\\d+(?:\\.\\d+)?) pt").matchEntire(part) ?: throw BadParameter("insets", s)
            if (sides.put(m.groupValues[1][0], m.groupValues[2].toDouble()) != null) throw BadParameter("insets", s, "a side twice")
        }
        return Insets(sides['T'] ?: 0.0, sides['B'] ?: 0.0, sides['L'] ?: 0.0, sides['R'] ?: 0.0)
    }

    /** `{defect}`. */
    fun defect(s: String): Defect {
        if (s == "an unreadable body") return Defect.UnreadableBody
        if (s == "an undecodable file") return Defect.UndecodableFile
        Regex("an image of (\\d+) × (\\d+) px").matchEntire(s)?.let {
            return Defect.ImageOfSize(it.groupValues[1].toInt(), it.groupValues[2].toInt())
        }
        if (s.startsWith("a pixel of ")) return Defect.PixelOf(metres(s.removePrefix("a pixel of ")))
        throw BadParameter("defect", s)
    }

    /** `{text-tolerance}`. */
    fun textTolerance(s: String): TextTolerance {
        Regex("with each time ±(\\d+(?:\\.\\d+)?) min").matchEntire(s)?.let {
            return TextTolerance(TextTolerance.Kind.TIME_MIN, it.groupValues[1].toDouble())
        }
        Regex("with each number ±(\\d+(?:\\.\\d+)?) % of its value").matchEntire(s)?.let {
            return TextTolerance(TextTolerance.Kind.NUMBER_PERCENT, it.groupValues[1].toDouble())
        }
        Regex("with each number ±(\\d+(?:\\.\\d+)?)").matchEntire(s)?.let {
            return TextTolerance(TextTolerance.Kind.NUMBER, it.groupValues[1].toDouble())
        }
        throw BadParameter("text-tolerance", s)
    }

    /** The works of STEPS.md 6.16 (`{work}`), as written. */
    val WORKS = listOf(
        "the sun position, events and day length at the timed view's centre",
        "the altitude at the timed view's centre",
        "the horizon at the timed view's centre",
        "the sun periods at the timed view's centre",
        "the overlay of the timed view",
        "a fresh day of the timed view",
        "the day of the timed view after a pan by half its width to the east",
        "a fresh day of the timed view after a pan by half its width to the east"
    )

    fun work(s: String): String = s.also { if (it !in WORKS) throw BadParameter("work", s) }

    /** `{computation}`. */
    fun computation(s: String): ComputationWord = when (s) {
        "Sun & shade computation", "Sun & shade computations" -> ComputationWord.SUN_AND_SHADE
        "horizon computation", "horizon computations" -> ComputationWord.HORIZON
        else -> throw BadParameter("computation", s)
    }

    /** `{region-state}`. */
    fun regionState(s: String): RegionState {
        Regex("complete, downloaded (.+) ago").matchEntire(s)?.let { return RegionState.Complete(durationMs(it.groupValues[1])) }
        Regex("incomplete at (\\d+) %").matchEntire(s)?.let {
            val p = it.groupValues[1].toInt()
            if (p > 99) throw BadParameter("region-state", s, "0 to 99 %")
            return RegionState.Incomplete(p)
        }
        throw BadParameter("region-state", s)
    }

    /** An enumeration whose values are written as listed: each constant's [Worded.words]. */
    inline fun <reified E> enumOf(arg: Arg): E where E : Enum<E>, E : Worded =
        enumValues<E>().firstOrNull { it.words == arg.text } ?: throw BadParameter(arg.type, arg.text)
}

/** An enumeration constant with the words that STEPS.md 3.3 writes for it. */
interface Worded {
    val words: String
}

/** `{target}` (3.2): an element by its test id, or by its visible text (3.4). */
sealed interface Target {
    /** `#<id>`. */
    data class Id(val id: String) : Target {
        override fun toString() = "`#$id`"
    }

    /** A visible text; in a dialog of the platform letter case is ignored (3.2). */
    data class Text(val text: String) : Target {
        override fun toString() = "`$text`"
    }
}

/** `{time}`: a wall-clock time, with the offset at which the clock shows it when one is written. */
data class WallTime(val local: LocalTime, val offset: ZoneOffset?, val withSeconds: Boolean)

/** `{datetime}`. */
data class DateTime(val date: LocalDate, val time: WallTime)

/** `{instant}`: an instant of S, as written. */
sealed interface InstantSpec {
    /** `{n} s`: that long after the scenario's start. */
    data class Elapsed(val ms: Long) : InstantSpec

    data class At(val dateTime: DateTime) : InstantSpec

    /** `{duration} after {request}`. */
    data class After(val ms: Long, val request: RequestRef) : InstantSpec
}

/** `{tolerance}`: a value and its unit (`pt`, `m`, `ms`, `s`, `min`, `°`, `%`, `per channel`, or `` for none). */
data class Tolerance(val value: Double, val unit: String)

/** `{point}` (3.5). */
sealed interface PointSpec {
    /** Offset from the map's centre in pt, x to the right, y downwards. */
    data class FromCrosshair(val dxPt: Double, val dyPt: Double) : PointSpec

    data class MapPosition(val position: Position) : PointSpec

    /** On the strip, the middle of the step that holds that time of the selected day. */
    data class TapeAt(val time: WallTime) : PointSpec

    /** At the strip's middle height, this far from the needle (negative: left). */
    data class FromNeedle(val dxPt: Double) : PointSpec

    data class CentreOf(val target: Target) : PointSpec
}

/** `{requests}` (3.6): the requests that an answer rule applies to. */
sealed interface RequestsSpec {
    data class EveryTo(val server: String) : RequestsSpec

    /** The next n requests to the server, sent from now on. */
    data class NextTo(val n: Int, val server: String) : RequestsSpec

    /** Every tile of the server (map or elevation), of those zooms (null: every zoom). */
    data class EveryTile(val server: String, val zooms: Set<Int>?) : RequestsSpec

    data class Tile(val server: String, val key: TileKeyH) : RequestsSpec

    data object EverySearch : RequestsSpec

    /** Searches whose decoded `q` equals the text. */
    data class SearchFor(val text: String) : RequestsSpec
}

/** `{request-kind}` (3.6): what a count counts. */
sealed interface RequestKind {
    data class ToServer(val server: String) : RequestKind

    data class Tiles(val server: String, val zooms: Set<Int>?) : RequestKind

    data object Searches : RequestKind

    data class ForTile(val server: String, val key: TileKeyH) : RequestKind

    data class ForSearch(val text: String) : RequestKind

    /** Distinct keys among the tile requests. */
    data class DifferentTiles(val server: String, val zooms: Set<Int>?) : RequestKind
}

/** `{request}`: the first or the last request of a kind (ToServer, ForTile or ForSearch). */
data class RequestRef(val first: Boolean, val kind: RequestKind)

/** `{count}`: compared exactly (3.8). */
data class Count(val kind: Kind, val n: Int) {
    enum class Kind { EXACTLY, AT_MOST, AT_LEAST }

    fun holds(actual: Int): Boolean = when (kind) {
        Kind.EXACTLY -> actual == n
        Kind.AT_MOST -> actual <= n
        Kind.AT_LEAST -> actual >= n
    }

    override fun toString() = when {
        kind == Kind.EXACTLY && n == 0 -> "no"
        kind == Kind.EXACTLY -> "exactly $n"
        kind == Kind.AT_MOST -> "at most $n"
        else -> "at least $n"
    }
}

data class Accuracy(val metres: Double?)

data class Insets(val topPt: Double, val bottomPt: Double, val leftPt: Double, val rightPt: Double)

sealed interface Defect {
    data object UnreadableBody : Defect

    data object UndecodableFile : Defect

    data class ImageOfSize(val width: Int, val height: Int) : Defect

    data class PixelOf(val heightM: Double) : Defect
}

data class TextTolerance(val kind: Kind, val value: Double) {
    enum class Kind { TIME_MIN, NUMBER, NUMBER_PERCENT }
}

sealed interface RegionState {
    data class Complete(val agoMs: Long) : RegionState

    data class Incomplete(val percent: Int) : RegionState
}

enum class ComputationWord { SUN_AND_SHADE, HORIZON }

enum class Dir(override val words: String) : Worded { LEFT("left"), RIGHT("right"), UP("up"), DOWN("down") }

enum class Side(override val words: String) : Worded { ABOVE("above"), BELOW("below"), LEFT_OF("left of"), RIGHT_OF("right of") }

enum class StateWord(override val words: String) : Worded {
    SUN(
        "sun"
    ),
    SHADE("shade"),
    NIGHT("night"),
    UNKNOWN("unknown"),
    NOT_COMPUTED("not computed")
}

enum class AccessWord(override val words: String) : Worded {
    NOT_DECIDED("not decided"),
    PRECISE("precise"),
    APPROXIMATE("approximate"),
    PRECISE_THIS_SESSION("precise for this session only"),
    REFUSED("refused"),
    REFUSED_FOR_GOOD("refused for good")
}

enum class AnswerWord(override val words: String) : Worded {
    ALLOWS_PRECISE("allows precise access"),
    ALLOWS_APPROXIMATE("allows approximate access"),
    ALLOWS_ONCE("allows access once"),
    REFUSES("refuses"),
    REFUSES_FOR_GOOD("refuses for good"),
    CLOSES("closes the prompt without deciding")
}

enum class DeviceSetting(override val words: String) : Worded {
    REDUCE_MOTION("reduce-motion setting"),
    SCREEN_READER("screen reader"),
    DARK_MODE("dark mode"),
    TWELVE_HOUR("12-hour clock")
}

enum class StoredWord(override val words: String) : Worded { SAVED_PLACES("the saved places"), BROWSED_TILES("some browsed tiles") }

enum class SettingsPage(override val words: String) : Worded { APP("the app's page"), LOCATION("the location settings") }

enum class Identity(override val words: String) : Worded { APPLICATION_ID("application id"), BUNDLE_ID("bundle identifier"), NAME("name") }

enum class Bound(override val words: String) : Worded { AT_MOST("at most"), LESS_THAN("less than") }

enum class RoleWord(override val words: String) : Worded {
    BUTTON("a button"),
    SWITCH("a switch"),
    SLIDER("a slider"),
    ADJUSTABLE("an adjustable control"),
    LINK("a link"),
    HEADING("a heading"),
    TEXT_FIELD("a text field"),
    SINGLE_CHOICES("a group of single choices")
}

enum class Kept(override val words: String) : Worded {
    SAVED_PLACES("the saved places"),
    STORED_TILES("the stored tiles"),
    OFFLINE_REGIONS("the offline regions"),
    SETTINGS("the settings")
}
