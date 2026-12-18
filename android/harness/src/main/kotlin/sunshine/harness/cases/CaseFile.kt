package sunshine.harness.cases

import java.io.File
import java.time.LocalDate
import java.time.ZoneId
import org.tomlj.Toml
import org.tomlj.TomlArray
import org.tomlj.TomlTable
import sunshine.core.LatLon
import sunshine.core.TileKey

/** A case that cannot be read as `spec/cases/README.md` defines it: the case fails with this sentence (README 2.8). */
class Malformed(message: String) : Exception(message)

/**
 * One case of `spec/cases/` or `spec/extra-cases/`, read strictly (design D6.1, QA-4).
 *
 * [expected] holds each field of `[expected]` in its checked form (see each kind's reader below);
 * [written] holds it as the case writes it, for the report (DX-5). Where the case lists several
 * points (README 2.2) or azimuths (3.7), [items] is their number and every per-item field holds one
 * value per item; else [items] is null and a per-item field holds a list of one value.
 */
class Case(
    val name: String,
    val ref: String,
    val description: String,
    val rules: List<String>,
    val kind: Kind,
    val dem: List<String>,
    val platforms: List<String>?,
    val input: KindInput,
    val expected: Map<String, Any?>,
    val written: Map<String, Any?>,
    val tolerance: Map<String, Double>,
    val items: Int?
)

/** An event of `sun-events` as a case expects it (README 3.2). */
sealed interface EventExpected {
    data object Present : EventExpected

    data object Absent : EventExpected

    data class At(val instantMs: Long) : EventExpected
}

/** A window of `sun-events` (`…_between`, README 3.2): from [fromMs] to [toMs], both included. */
data class EventWindow(val fromMs: Long, val toMs: Long)

/** A region of `overlay` (README 3.10): north_from_m ≤ n < north_to_m, an omitted bound unbounded. */
data class RegionExpected(val northFromM: Double?, val northToM: Double?, val state: String)

/**
 * Reads `case.toml` (README section 1) into a [Case], strictly: an unknown field, kind, tile set
 * name, form or type fails the case as [Malformed], naming the field. Trust-critical (QA-8).
 */
object CaseFile {
    /** The four events of `sun-events`, by their field names. */
    val EVENTS = listOf("civil_dawn", "sunrise", "sunset", "civil_dusk")

    /** The states of a cell or a point (LIGHT-1), as a case writes them. */
    val STATES = listOf("sun", "shade", "unknown")

    private val PLATFORMS = listOf("android", "ios", "web")
    private val SET_NAME = Regex("^T-[A-Z]+(?:-O)?$")
    private val REF = Regex("^REF-[1-9][0-9]*$")
    private val KEY = Regex("^(0|[1-9][0-9]?)/(0|[1-9][0-9]*)/(0|[1-9][0-9]*)$")
    private val RGB = Regex("^#[0-9A-Fa-f]{6}$")

    /** Reads `<folder>/case.toml`; [Malformed] says why it cannot be read. */
    fun read(folder: File): Case {
        val file = File(folder, "case.toml")
        if (!file.isFile) throw Malformed("${folder.name} has no case.toml")
        return parse(folder.name, file.readText())
    }

    /** The `platforms` field of a case (README 1): the platforms it runs on, or null for all three. */
    fun platforms(folder: File): List<String>? {
        val top = Fields("case.toml", toml(File(folder, "case.toml").readText()))
        return top.stringListOrNull("platforms")?.also { list ->
            list.forEach { if (it !in PLATFORMS) throw Malformed("platforms names \"$it\", which is no platform") }
        }
    }

    /** Reads the text of a `case.toml` of the case [name]. */
    fun parse(name: String, text: String): Case {
        val top = Fields("case.toml", toml(text))
        val ref = top.string("ref")
        if (ref.isNotEmpty() && !REF.matches(ref)) throw Malformed("ref is \"$ref\", neither \"REF-<n>\" nor \"\"")
        val description = top.string("description")
        val rules = top.stringList("rules")
        val kindId = top.string("kind")
        val kind = Kind.of(kindId) ?: throw Malformed("the kind \"$kindId\" is unknown (spec/cases/README.md section 3)")
        val dem = top.stringList("dem")
        dem.forEach { if (!SET_NAME.matches(it)) throw Malformed("dem names \"$it\", which is no tile set of spec/testdata/SETS.md") }
        if (dem.toSet().size != dem.size) throw Malformed("dem names a tile set twice")
        val platforms = top.stringListOrNull("platforms")
        platforms?.forEach { if (it !in PLATFORMS) throw Malformed("platforms names \"$it\", which is no platform") }
        val input = Fields("[input]", top.table("input"))
        val expected = Fields("[expected]", top.table("expected"))
        val tolerance = top.table("tolerance")
        top.end("a case")
        if (expected.map.isEmpty()) throw Malformed("[expected] holds no field")
        val read = Reader(kind, dem, input, expected)
        val form = read.form()
        input.end("the kind ${kind.id}")
        expected.end("the kind ${kind.id}")
        val tolerances = tolerances(kind, tolerance, read.numeric, read.ownTolerances)
        return Case(
            name = name,
            ref = ref,
            description = description,
            rules = rules,
            kind = kind,
            dem = dem,
            platforms = platforms,
            input = form,
            expected = read.checked,
            written = expected.map.filterKeys { it in read.checked },
            tolerance = tolerances,
            items = read.items
        )
    }

    private fun toml(text: String): Map<String, Any?> {
        val result = Toml.parse(text)
        if (result.hasErrors()) throw Malformed("case.toml is no TOML: ${result.errors().first()}")
        @Suppress("UNCHECKED_CAST")
        return plain(result, "case.toml") as Map<String, Any?>
    }

    /** TOML's values as Kotlin's: tables as maps in their order, arrays as lists, integers as Long. */
    private fun plain(value: Any?, path: String): Any? = when (value) {
        is TomlTable -> LinkedHashMap<String, Any?>().also { map ->
            value.keySet().forEach {
                map[it] =
                    plain(value.get(listOf(it)), "$path.$it")
            }
        }

        is TomlArray -> value.toList().mapIndexed { i, v -> plain(v, "$path[$i]") }

        is Long, is String, is Boolean -> value

        is Double -> if (value.isFinite()) value else throw Malformed("$path is $value, which is no number a case uses")

        else -> throw Malformed("$path holds a value of a type that no case uses (${value?.javaClass?.simpleName})")
    }

    /**
     * The tolerances (README 2.7): for each numeric field f of the kind, f, f_below and f_above, or
     * f_percent, in the field's unit; and the kind's own entries. Each a number of 0 or more.
     */
    private fun tolerances(kind: Kind, table: Map<String, Any?>, numeric: Set<String>, own: Set<String>): Map<String, Double> {
        val out = LinkedHashMap<String, Double>()
        for ((key, value) in table) {
            val field = numeric.firstOrNull { key == it || key == "${it}_below" || key == "${it}_above" || key == "${it}_percent" }
            if (field == null && key !in own) throw Malformed("[tolerance] holds `$key`, which the kind ${kind.id} does not define")
            val t = number(value, "[tolerance].$key")
            if (t < 0) throw Malformed("[tolerance].$key is negative")
            if (key == "edge_cells" && t != Math.rint(t)) throw Malformed("[tolerance].edge_cells is a whole number of cells")
            out[key] = t
        }
        for (f in numeric) {
            val forms = listOf(f, "${f}_below", "${f}_above", "${f}_percent").filter { it in out }
            val plainOrPercent = forms.count { it == f || it == "${f}_percent" }
            if (plainOrPercent > 1 || (plainOrPercent == 1 && forms.size > 1)) {
                throw Malformed("[tolerance] gives `$f` in two forms (${forms.joinToString(", ")})")
            }
        }
        if ("boundary_minutes" in out &&
            "boundary_seconds" in out
        ) {
            throw Malformed("[tolerance] gives both boundary_minutes and boundary_seconds")
        }
        return out
    }

    // --- Values -----------------------------------------------------------------------------------

    internal fun number(value: Any?, path: String): Double = when (value) {
        is Long -> value.toDouble()
        is Double -> value
        else -> throw Malformed("$path must be a number, found ${shown(value)}")
    }

    internal fun integer(value: Any?, path: String): Long =
        value as? Long ?: throw Malformed("$path must be an integer, found ${shown(value)}")

    internal fun string(value: Any?, path: String): String =
        value as? String ?: throw Malformed("$path must be a string, found ${shown(value)}")

    internal fun bool(value: Any?, path: String): Boolean =
        value as? Boolean ?: throw Malformed("$path must be true or false, found ${shown(value)}")

    internal fun list(value: Any?, path: String): List<Any?> {
        @Suppress("UNCHECKED_CAST")
        return value as? List<Any?> ?: throw Malformed("$path must be an array, found ${shown(value)}")
    }

    internal fun table(value: Any?, path: String): Map<String, Any?> {
        @Suppress("UNCHECKED_CAST")
        return value as? Map<String, Any?> ?: throw Malformed("$path must be a table, found ${shown(value)}")
    }

    /** `[lat, lon]` in degrees (EARTH-1). */
    internal fun position(value: Any?, path: String): LatLon {
        val pair = list(value, path)
        if (pair.size != 2) throw Malformed("$path must be [lat, lon], found ${shown(value)}")
        return position(number(pair[0], "$path[0]"), number(pair[1], "$path[1]"), path)
    }

    internal fun position(lat: Double, lon: Double, path: String): LatLon {
        if (lat < -90.0 || lat > 90.0 || lon < -180.0 || lon > 180.0) throw Malformed("$path is no position: $lat, $lon")
        return LatLon(lat, lon)
    }

    /** A tile key `z/x/y` (README 2.4). */
    internal fun tileKey(value: Any?, path: String): TileKey {
        val text = string(value, path)
        val m = KEY.matchEntire(text) ?: throw Malformed("$path is \"$text\", no tile key z/x/y")
        val z = m.groupValues[1].toInt()
        val x = m.groupValues[2].toLongOrNull()
        val y = m.groupValues[3].toLongOrNull()
        val n = 1L shl z
        if (z > 24 || x == null || y == null || x >= n || y >= n) throw Malformed("$path is \"$text\", no tile of the Web Mercator grid")
        return TileKey(z, x.toInt(), y.toInt())
    }

    /** A colour `#RRGGBB`, as 0xRRGGBB. */
    internal fun rgb(value: Any?, path: String): Int {
        val text = string(value, path)
        if (!RGB.matches(text)) throw Malformed("$path is \"$text\", no colour #RRGGBB")
        return text.substring(1).toInt(16)
    }

    internal fun shown(value: Any?): String = when (value) {
        null -> "nothing"
        is String -> "\"$value\""
        else -> value.toString()
    }

    /** One table of the case, whose fields are taken one by one; [end] fails on any field not taken. */
    internal class Fields(val where: String, val map: Map<String, Any?>) {
        private val taken = HashSet<String>()

        fun has(key: String) = map.containsKey(key)

        fun take(key: String): Any? {
            taken += key
            return map[key]
        }

        fun required(key: String): Any? {
            if (!has(key)) throw Malformed("$where: `$key` is missing")
            return take(key)
        }

        fun string(key: String) = CaseFile.string(required(key), "$where.$key")

        fun number(key: String) = CaseFile.number(required(key), "$where.$key")

        fun numberOrNull(key: String) = if (has(key)) number(key) else null

        fun table(key: String) = CaseFile.table(required(key), "$where.$key")

        fun stringList(key: String) = CaseFile.list(required(key), "$where.$key").mapIndexed { i, v ->
            CaseFile.string(v, "$where.$key[$i]")
        }

        fun stringListOrNull(key: String) = if (has(key)) stringList(key) else null

        fun end(owner: String) {
            val unknown = map.keys.filter { it !in taken }
            if (unknown.isNotEmpty()) {
                throw Malformed("$where holds ${unknown.joinToString(", ") { "`$it`" }}, which $owner does not define")
            }
        }
    }

    /** The reading of one kind's `[input]` and `[expected]`. */
    private class Reader(val kind: Kind, val dem: List<String>, val input: Fields, val expected: Fields) {
        val checked = LinkedHashMap<String, Any?>()
        var numeric: Set<String> = emptySet()
        var ownTolerances: Set<String> = emptySet()
        var items: Int? = null

        fun form(): KindInput = when (kind) {
            Kind.SUN_POSITION -> sunPosition()
            Kind.SUN_EVENTS -> sunEvents()
            Kind.DAY_STEPS -> daySteps()
            Kind.SUN_PERIODS -> sunPeriods()
            Kind.TERRARIUM_DECODE -> terrariumDecode()
            Kind.ELEVATION -> elevation()
            Kind.HORIZON -> horizon()
            Kind.HEIGHT_BOUND -> heightBound()
            Kind.POINT_STATE -> pointState()
            Kind.OVERLAY -> overlay()
            Kind.MAP_SCALE -> mapScale()
            Kind.WGS84_TO_LV95 -> wgs84ToLv95()
            Kind.LV95_TO_WGS84 -> lv95ToWgs84()
            Kind.COORDINATE_TEXT -> coordinateText()
            Kind.COORDINATE_SEARCH -> coordinateSearch()
            Kind.DISTANCE -> distance()
        }

        // --- Reading [expected] ---

        /** Takes the field if the case gives it; [check] gives its checked form. */
        private fun <T> field(name: String, check: (Any?, String) -> T) {
            if (expected.has(name)) checked[name] = check(expected.take(name), "[expected].$name")
        }

        /** A per-item field (README 2.2): one value, or with [items] a list of one value per item; kept as a list. */
        private fun <T> perItem(name: String, check: (Any?, String) -> T) = field(name) { value, path ->
            val n = items
            if (n == null) {
                listOf(check(value, path))
            } else {
                val values = list(value, path)
                if (values.size != n) throw Malformed("$path holds ${values.size} values for $n items")
                values.mapIndexed { i, v -> check(v, "$path[$i]") }
            }
        }

        /** A list with one value per entry of an input list of [size] entries. */
        private fun <T> sized(name: String, size: Int, of: String, check: (Any?, String) -> T) = field(name) { value, path ->
            val values = list(value, path)
            if (values.size != size) throw Malformed("$path holds ${values.size} values for the $size entries of $of")
            values.mapIndexed { i, v -> check(v, "$path[$i]") }
        }

        private fun state(value: Any?, path: String): String {
            val s = string(value, path)
            if (s !in STATES) throw Malformed("$path is \"$s\", no state (${STATES.joinToString(", ")})")
            return s
        }

        // --- Reading [input] ---

        private fun inputPosition() = position(input.number("lat"), input.number("lon"), "[input] lat, lon")

        private fun inputZone() = CaseTime.zone(input.string("zone"))

        private fun inputDate() = CaseTime.date(input.string("date"))

        /** `lat` and `lon`, or `points` (README 2.2); sets [items] for points. */
        private fun points(): List<LatLon> {
            val hasPoint = input.has("lat") || input.has("lon")
            if (input.has("points")) {
                if (hasPoint) throw Malformed("[input] gives both points and lat, lon")
                val list = list(input.take("points"), "[input].points")
                if (list.isEmpty()) throw Malformed("[input].points is empty")
                items = list.size
                return list.mapIndexed { i, v -> position(v, "[input].points[$i]") }
            }
            return listOf(inputPosition())
        }

        /** The synthetic terrain of README 2.5 or the tiles of `dem`: exactly one. */
        private fun terrain(): SyntheticTerrain? {
            val synthetic = if (input.has("terrain")) synthetic(table(input.take("terrain"), "[input.terrain]")) else null
            if (synthetic != null && dem.isNotEmpty()) throw Malformed("a case on synthetic terrain has dem = [] (README 2.5)")
            if (synthetic == null &&
                dem.isEmpty()
            ) {
                throw Malformed("the kind ${kind.id} needs terrain: [input.terrain] or the tile sets of dem")
            }
            return synthetic
        }

        private fun sunPosition(): KindInput {
            val p = inputPosition()
            val date = inputDate()
            val zone = inputZone()
            val instant = CaseTime.instant(input.string("time"), date, zone)
            numeric = setOf("azimuth_deg", "elevation_deg", "geometric_elevation_deg", "refraction_deg")
            numeric.forEach { f -> field(f, ::number) }
            field("elevation_below_zero", ::bool)
            field("above_horizon", ::bool)
            return SunPositionInput(p, date, zone, instant)
        }

        private fun sunEvents(): KindInput {
            val p = inputPosition()
            val date = inputDate()
            val zone = inputZone()
            for (event in EVENTS) {
                field(event) { value, path ->
                    when (val s = string(value, path)) {
                        "present" -> EventExpected.Present
                        "absent" -> EventExpected.Absent
                        else -> EventExpected.At(timeAt(s, date, zone, path))
                    }
                }
                field("${event}_between") { value, path ->
                    val pair = list(value, path)
                    if (pair.size != 2) throw Malformed("$path must hold two times")
                    EventWindow(
                        timeAt(string(pair[0], "$path[0]"), date, zone, path),
                        timeAt(string(pair[1], "$path[1]"), date, zone, path)
                    )
                }
            }
            field("day_length_minutes", ::number)
            field("whole_day") { value, path ->
                string(value, path).also {
                    if (it !in
                        listOf("above", "below", "neither")
                    ) {
                        throw Malformed("$path is \"$it\", not above, below or neither")
                    }
                }
            }
            field("order") { value, path ->
                val names = list(value, path).mapIndexed { i, v -> string(v, "$path[$i]") }
                names.forEach { if (it !in EVENTS) throw Malformed("$path names \"$it\", no event (${EVENTS.joinToString(", ")})") }
                if (names.toSet().size != names.size) throw Malformed("$path names an event twice")
                names
            }
            numeric = setOf("day_length_minutes")
            ownTolerances = setOf("event_minutes")
            return SunEventsInput(p, date, zone)
        }

        private fun daySteps(): KindInput {
            val date = inputDate()
            val zone = inputZone()
            val steps = list(input.required("step_minutes"), "[input].step_minutes").mapIndexed { i, v ->
                integer(v, "[input].step_minutes[$i]").also {
                    if (it <= 0 ||
                        it > 1440
                    ) {
                        throw Malformed("[input].step_minutes[$i] is no step size")
                    }
                }.toInt()
            }
            if (steps.isEmpty()) throw Malformed("[input].step_minutes is empty")
            field("day_length_hours", ::number)
            sized("step_counts", steps.size, "step_minutes") { v, path -> integer(v, path) }
            numeric = setOf("day_length_hours")
            return DayStepsInput(date, zone, steps)
        }

        private fun sunPeriods(): KindInput {
            val p = inputPosition()
            val date = inputDate()
            val zone = inputZone()
            val horizon = input.numberOrNull("horizon_deg")
            if (horizon != null && dem.isNotEmpty()) throw Malformed("a synthetic horizon reads no terrain: dem must be [] (README 3.4)")
            if (horizon == null && dem.isEmpty()) throw Malformed("the kind sun-periods needs the tile sets of dem or horizon_deg")
            field("periods") { value, path ->
                list(value, path).mapIndexed { i, v ->
                    val pair = list(v, "$path[$i]")
                    if (pair.size != 2) throw Malformed("$path[$i] must be [start, end]")
                    Period(
                        timeAt(string(pair[0], "$path[$i][0]"), date, zone, path),
                        timeAt(string(pair[1], "$path[$i][1]"), date, zone, path)
                    )
                }
            }
            field("min_period_count") { v, path -> integer(v, path).also { if (it < 0) throw Malformed("$path is negative") } }
            ownTolerances = setOf("boundary_minutes", "boundary_seconds", "sliver_minutes")
            return SunPeriodsInput(p, date, zone, horizon)
        }

        private fun terrariumDecode(): KindInput {
            val colours = list(input.required("rgb"), "[input].rgb").mapIndexed { i, v -> rgb(v, "[input].rgb[$i]") }
            sized("heights_m", colours.size, "rgb", ::number)
            numeric = setOf("heights_m")
            return TerrariumDecodeInput(colours)
        }

        private fun elevation(): KindInput {
            val points = points()
            val zoom = integer(input.required("zoom"), "[input].zoom")
            if (zoom < 0 || zoom > 24) throw Malformed("[input].zoom is no DEM zoom")
            val tile = if (input.has("tile_size_px") || input.has("tile_heights_m")) {
                val size = integer(input.required("tile_size_px"), "[input].tile_size_px")
                if (size < 1 || size > 512) throw Malformed("[input].tile_size_px is no tile size")
                val rows = list(input.required("tile_heights_m"), "[input].tile_heights_m").mapIndexed { r, row ->
                    list(row, "[input].tile_heights_m[$r]").mapIndexed { c, h -> number(h, "[input].tile_heights_m[$r][$c]") }
                }
                if (rows.size.toLong() != size ||
                    rows.any { it.size.toLong() != size }
                ) {
                    throw Malformed("[input].tile_heights_m is not $size × $size heights")
                }
                if (zoom != 0L) throw Malformed("a synthetic tile covers the world at zoom = 0 (README 3.6)")
                SyntheticTile(size.toInt(), rows)
            } else {
                null
            }
            val samples = if (input.has("samples")) {
                list(input.take("samples"), "[input].samples").mapIndexed { i, v ->
                    val s = Fields("[input].samples[$i]", table(v, "[input].samples[$i]"))
                    val column = integer(s.required("column"), "${s.where}.column")
                    val row = integer(s.required("row"), "${s.where}.row")
                    if (column !in 0L..511L || row !in 0L..511L) throw Malformed("${s.where}: columns and rows run from 0 to 511")
                    Sample(
                        tileKey(s.required("tile"), "${s.where}.tile"),
                        column.toInt(),
                        row.toInt(),
                        rgb(s.required("rgb"), "${s.where}.rgb")
                    ).also {
                        s.end("a sample")
                    }
                }.also { if (it.isEmpty()) throw Malformed("[input].samples is empty") }
            } else {
                null
            }
            val sources = listOfNotNull(if (dem.isNotEmpty()) "dem" else null, tile?.let { "tile_heights_m" }, samples?.let { "samples" })
            if (sources.size >
                1
            ) {
                throw Malformed(
                    "the data of an elevation come from exactly one of dem, a synthetic tile and samples; found ${sources.joinToString(
                        " and "
                    )}"
                )
            }
            perItem("elevation_m", ::number)
            perItem("known", ::bool)
            perItem("tiles") { value, path ->
                val keys = list(value, path).mapIndexed { i, k -> tileKey(k, "$path[$i]") }
                if (keys.toSet().size != keys.size) throw Malformed("$path names a tile twice in a set")
                keys.toSet()
            }
            if (expected.has("sample_heights_m") && samples == null) throw Malformed("[expected].sample_heights_m needs samples")
            samples?.let { sized("sample_heights_m", it.size, "samples", ::number) }
            perItem("fraction_east", ::number)
            perItem("fraction_south", ::number)
            numeric = setOf("elevation_m", "sample_heights_m", "fraction_east", "fraction_south")
            return ElevationInput(points, zoom.toInt(), tile, samples, recorded = sources.isEmpty())
        }

        private fun horizon(): KindInput {
            val p = inputPosition()
            val azimuths = if (input.has("azimuth_deg")) {
                when (val a = input.take("azimuth_deg")) {
                    is List<*> -> a.mapIndexed { i, v -> number(v, "[input].azimuth_deg[$i]") }.also {
                        if (it.isEmpty()) throw Malformed("[input].azimuth_deg is empty")
                        items = it.size
                    }

                    else -> listOf(number(a, "[input].azimuth_deg"))
                }
            } else {
                null
            }
            val terrain = terrain()
            for (f in listOf("angle_deg", "complete", "lower_deg", "upper_deg")) {
                if (expected.has(f) && azimuths == null) throw Malformed("[expected].$f needs [input].azimuth_deg")
            }
            perItem("angle_deg", ::number)
            perItem("complete", ::bool)
            perItem("lower_deg", ::number)
            perItem("upper_deg", ::number)
            field("eye_m", ::number)
            numeric = setOf("angle_deg", "lower_deg", "upper_deg", "eye_m")
            return HorizonInput(p, azimuths, terrain)
        }

        private fun heightBound(): KindInput {
            val points = points()
            perItem("height_bound_m", ::number)
            numeric = setOf("height_bound_m")
            return HeightBoundInput(points)
        }

        private fun pointState(): KindInput {
            val p = inputPosition()
            val terrain = terrain()
            val sun = if (input.has("sun_azimuth_deg") || input.has("upper_edge_deg")) {
                if (input.has("times") || input.has("date") ||
                    input.has("zone")
                ) {
                    throw Malformed("a case has either a synthetic sun or a date, times and zone (README 2.6)")
                }
                val edges = list(input.required("upper_edge_deg"), "[input].upper_edge_deg").mapIndexed { i, v ->
                    number(v, "[input].upper_edge_deg[$i]")
                }
                PointSun.Synthetic(input.number("sun_azimuth_deg"), edges)
            } else {
                val date = inputDate()
                val zone = inputZone()
                val times = list(input.required("times"), "[input].times").mapIndexed { i, v ->
                    timeAt(string(v, "[input].times[$i]"), date, zone, "[input].times[$i]")
                }
                PointSun.AtInstants(date, zone, times)
            }
            val count = when (sun) {
                is PointSun.Synthetic -> sun.upperEdgesDeg.size
                is PointSun.AtInstants -> sun.instantsMs.size
            }
            if (count == 0) throw Malformed("[input] gives no instant and no upper edge")
            sized("states", count, if (sun is PointSun.Synthetic) "upper_edge_deg" else "times", ::state)
            return PointStateInput(p, terrain, sun)
        }

        private fun overlay(): KindInput {
            val centre = inputPosition()
            val zoom = input.number("zoom")
            val width = input.number("width_pt")
            val height = input.number("height_pt")
            if (width <= 0 || height <= 0) throw Malformed("[input]: the map view has no size")
            val label = input.string("resolution")
            val resolution = Resolution.of(label) ?: throw Malformed("[input].resolution is \"$label\", not Fast, Normal or Detailed")
            val terrain = terrain()
            val sun = if (input.has("sun_azimuth_deg") || input.has("upper_edge_deg")) {
                if (input.has("time") || input.has("date") ||
                    input.has("zone")
                ) {
                    throw Malformed("a case has either a synthetic sun or a date, time and zone (README 2.6)")
                }
                OverlaySun.Synthetic(input.number("sun_azimuth_deg"), input.number("upper_edge_deg"))
            } else {
                val date = inputDate()
                val zone = inputZone()
                OverlaySun.AtInstant(date, zone, CaseTime.instant(input.string("time"), date, zone))
            }
            field("centre_cell", ::state)
            field("all_cells", ::state)
            field("known_cells", ::state)
            field("regions") { value, path ->
                list(value, path).mapIndexed { i, v ->
                    val r = Fields("$path[$i]", table(v, "$path[$i]"))
                    RegionExpected(
                        r.numberOrNull("north_from_m"),
                        r.numberOrNull("north_to_m"),
                        state(r.required("state"), "$path[$i].state")
                    ).also {
                        r.end("a region")
                    }
                }
            }
            field("min_point_agreement_percent", ::number)
            field("shade5_tiles_only", ::bool)
            ownTolerances = setOf("edge_cells")
            return OverlayInput(
                centre,
                zoom,
                width,
                height,
                resolution,
                terrain,
                sun,
                agreementWanted = expected.has("min_point_agreement_percent")
            )
        }

        private fun mapScale(): KindInput {
            val centre = inputPosition()
            val zoom = input.number("zoom")
            val width = input.number("width_pt")
            val height = input.number("height_pt")
            numeric = setOf("m_per_pt", "width_km")
            numeric.forEach { f -> field(f, ::number) }
            return MapScaleInput(centre, zoom, width, height)
        }

        private fun wgs84ToLv95(): KindInput {
            val points = if (input.has("lat_dms") || input.has("lon_dms")) {
                if (input.has("lat") || input.has("lon") || input.has("points")) throw Malformed("[input] gives a position in two forms")
                listOf(
                    position(
                        dms(input.required("lat_dms"), "[input].lat_dms"),
                        dms(input.required("lon_dms"), "[input].lon_dms"),
                        "[input] lat_dms, lon_dms"
                    )
                )
            } else {
                points()
            }
            perItem("e_m", ::number)
            perItem("n_m", ::number)
            perItem("defined", ::bool)
            numeric = setOf("e_m", "n_m")
            return Wgs84ToLv95Input(points)
        }

        /** `[degrees, minutes, seconds]`, all non-negative (README 2.1). */
        private fun dms(value: Any?, path: String): Double {
            val parts = list(value, path)
            if (parts.size != 3) throw Malformed("$path must be [degrees, minutes, seconds]")
            val (d, m, s) = parts.mapIndexed { i, v -> number(v, "$path[$i]") }
            if (d < 0 || m < 0 || s < 0) throw Malformed("$path holds a negative part")
            return d + m / 60.0 + s / 3600.0
        }

        private fun lv95ToWgs84(): KindInput {
            val e = input.number("e_m")
            val n = input.number("n_m")
            numeric = setOf("lat", "lon")
            numeric.forEach { f -> field(f, ::number) }
            return Lv95ToWgs84Input(e, n)
        }

        private fun coordinateText(): KindInput {
            val p = inputPosition()
            val label = input.string("format")
            val format = CoordinateFormat.of(label) ?: throw Malformed("[input].format is \"$label\", no format of EARTH-5")
            field("text", ::string)
            return CoordinateTextInput(p, format)
        }

        private fun coordinateSearch(): KindInput {
            val texts = list(input.required("texts"), "[input].texts").mapIndexed { i, v -> string(v, "[input].texts[$i]") }
            if (texts.isEmpty()) throw Malformed("[input].texts is empty")
            sized("positions", texts.size, "texts", ::position)
            ownTolerances = setOf("positions")
            return CoordinateSearchInput(texts)
        }

        private fun distance(): KindInput {
            val from = position(input.required("from"), "[input].from")
            val to = list(input.required("to"), "[input].to").mapIndexed { i, v -> position(v, "[input].to[$i]") }
            if (to.isEmpty()) throw Malformed("[input].to is empty")
            sized("distances_m", to.size, "to", ::number)
            numeric = setOf("distances_m")
            return DistanceInput(from, to)
        }

        private fun timeAt(text: String, date: LocalDate, zone: ZoneId, path: String): Long = try {
            CaseTime.instant(text, date, zone)
        } catch (e: Malformed) {
            throw Malformed("$path: ${e.message}")
        }

        private fun synthetic(map: Map<String, Any?>): SyntheticTerrain {
            val t = Fields("[input.terrain]", map)
            val ground = t.number("ground_m")
            val plain = t.numberOrNull("plain_m") ?: ground
            val sectors = tables(t, "sectors").map { s ->
                val heights = listOf("height_m", "above_eye_m", "elevation_deg").filter { s.has(it) }
                if (heights.size != 1) throw Malformed("${s.where} needs exactly one of height_m, above_eye_m and elevation_deg")
                val height = when (heights[0]) {
                    "height_m" -> SectorHeight.Absolute(s.number("height_m"))
                    "above_eye_m" -> SectorHeight.AboveEye(s.number("above_eye_m"))
                    else -> SectorHeight.Elevation(s.number("elevation_deg"))
                }
                Sector(s.number("from_m"), s.number("to_m"), s.number("azimuth_from_deg"), s.number("azimuth_to_deg"), height).also {
                    s.end("a sector")
                }
            }
            val bands = tables(t, "bands").map { b ->
                Band(b.number("north_from_m"), b.number("north_to_m"), b.number("height_m")).also { b.end("a band") }
            }
            val missing = tables(t, "missing").map { m ->
                Missing(m.number("from_m"), m.number("to_m"), m.number("azimuth_from_deg"), m.number("azimuth_to_deg")).also {
                    m.end("a sector of missing heights")
                }
            }
            t.end("a synthetic terrain (README 2.5)")
            return SyntheticTerrain(ground, plain, sectors, bands, missing)
        }

        private fun tables(t: Fields, key: String): List<Fields> = if (t.has(key)) {
            list(t.take(key), "${t.where}.$key").mapIndexed { i, v -> Fields("${t.where}.$key[$i]", table(v, "${t.where}.$key[$i]")) }
        } else {
            emptyList()
        }
    }
}
