package sunshine.harness.cases

import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.pow
import sunshine.core.LatLon
import sunshine.core.SunState
import sunshine.core.TileKey

/**
 * Derives each field of a case's `[expected]` from its kind's result, as `spec/cases/README.md`
 * section 3 defines the field, and compares it within the case's tolerance and no other (README 2.7,
 * QA-4). Returns every value that failed (DX-5); an empty list means that the case passes.
 * Trust-critical (QA-8). The harness's own arithmetic here (a minute's rounding, n of README 2.5,
 * EARTH-4's metres per pt for `edge_cells`) is written from the spec, never taken from the app.
 */
class KindChecks(private val case: Case, private val tilesRead: Set<TileKey>) {
    private val failures = ArrayList<ValueFailure>()
    private val tol = case.tolerance

    fun check(result: Any): List<ValueFailure> {
        when (val input = case.input) {
            is SunPositionInput -> sunPosition(result as SunPositionResult)
            is SunEventsInput -> sunEvents(input, result as SunEventsResult)
            is DayStepsInput -> daySteps(result as DayStepsResult)
            is SunPeriodsInput -> sunPeriods(input, result as SunPeriodsResult)
            is TerrariumDecodeInput -> list("heights_m", (result as TerrariumDecodeResult).heightsM)
            is ElevationInput -> elevation(input, result as ElevationResult)
            is HorizonInput -> horizon(input, result as HorizonResult)
            is HeightBoundInput -> perItemNumbers("height_bound_m", (result as HeightBoundResult).boundsM)
            is PointStateInput -> pointState(result as PointStateResult)
            is OverlayInput -> overlay(input, result as OverlayResult)
            is MapScaleInput -> mapScale(input, result as MapScaleResult)
            is Wgs84ToLv95Input -> wgs84ToLv95(result as Wgs84ToLv95Result)
            is Lv95ToWgs84Input -> lv95ToWgs84(result as Lv95ToWgs84Result)
            is CoordinateTextInput -> text(result as CoordinateTextResult)
            is CoordinateSearchInput -> coordinateSearch(result as CoordinateSearchResult)
            is DistanceInput -> list("distances_m", (result as DistanceResult).distancesM)
        }
        return failures
    }

    // --- Helpers ---------------------------------------------------------------------------------

    private fun expects(field: String) = case.expected.containsKey(field)

    private fun fail(field: String, expected: Any?, actual: Any?, tolerance: Any? = Compare.written(field.substringBefore('['), tol)) {
        failures += ValueFailure(field, expected, actual, tolerance)
    }

    /** The path of a per-item field's i-th value: with listed points or azimuths `field[i]`, else the field. */
    private fun path(field: String, i: Int) = if (case.items == null) field else "$field[$i]"

    /** The written expected value of a per-item field's i-th item. */
    private fun writtenItem(field: String, i: Int): Any? = if (case.items ==
        null
    ) {
        case.written[field]
    } else {
        (case.written[field] as List<*>)[i]
    }

    @Suppress("UNCHECKED_CAST")
    private fun <T> expectedItems(field: String) = case.expected[field] as List<T>

    /** A numeric field of one value. */
    private fun number(field: String, actual: Double, circular: Boolean = false) {
        if (!expects(field)) return
        val expected = case.expected[field] as Double
        if (!Compare.number(
                actual,
                expected,
                Compare.tolerance(field, tol),
                circular
            )
        ) {
            fail(field, case.written[field], numberOrNull(actual))
        }
    }

    private fun bool(field: String, actual: Boolean) {
        if (!expects(field)) return
        if (case.expected[field] != actual) fail(field, case.written[field], actual)
    }

    /** A list field with one number per entry of an input list, each with the field's tolerance (README 2.7: lists). */
    private fun list(field: String, actual: List<Double>) {
        if (!expects(field)) return
        val expected = expectedItems<Double>(field)
        val written = case.written[field] as List<*>
        if (actual.size != expected.size) {
            fail(field, written, actual.map(::numberOrNull))
            return
        }
        val t = Compare.tolerance(field, tol)
        expected.forEachIndexed { i, e -> if (!Compare.number(actual[i], e, t)) fail("$field[$i]", written[i], numberOrNull(actual[i])) }
    }

    /** A per-item numeric field (README 2.2): one value per point or azimuth. */
    private fun perItemNumbers(field: String, actual: List<Double>, circular: Boolean = false) {
        if (!expects(field)) return
        val expected = expectedItems<Double>(field)
        if (!sameCount(field, actual.size, actual.map(::numberOrNull))) return
        val t = Compare.tolerance(field, tol)
        expected.forEachIndexed { i, e ->
            if (!Compare.number(actual[i], e, t, circular)) fail(path(field, i), writtenItem(field, i), numberOrNull(actual[i]))
        }
    }

    private fun perItemBools(field: String, actual: List<Boolean>) {
        if (!expects(field)) return
        val expected = expectedItems<Boolean>(field)
        if (!sameCount(field, actual.size, actual)) return
        expected.forEachIndexed { i, e -> if (actual[i] != e) fail(path(field, i), writtenItem(field, i), actual[i]) }
    }

    /** Whether the adapter returned one value per item; a failure of the whole field otherwise. */
    private fun sameCount(field: String, count: Int, actual: Any?): Boolean {
        val n = case.items ?: 1
        if (count == n) return true
        fail(field, case.written[field], mapOf("values" to count, "for items" to n, "computed" to actual))
        return false
    }

    private fun numberOrNull(v: Double): Any? = if (v.isNaN()) {
        "unknown"
    } else if (v.isFinite()) {
        v
    } else {
        null
    }

    private fun stateWord(s: SunState) = s.name.lowercase()

    // --- Kinds ---------------------------------------------------------------------------------------

    private fun sunPosition(r: SunPositionResult) {
        number("azimuth_deg", r.azimuthDeg, circular = true)
        number("elevation_deg", r.apparentElevationDeg)
        number("geometric_elevation_deg", r.geometricElevationDeg)
        number("refraction_deg", r.apparentElevationDeg - r.geometricElevationDeg)
        bool("elevation_below_zero", r.apparentElevationDeg < 0.0)
        bool("above_horizon", r.aboveHorizon)
    }

    private fun sunEvents(input: SunEventsInput, r: SunEventsResult) {
        val eventTol = tol["event_minutes"] ?: 0.0
        val eventWritten = Compare.written("event_minutes", tol, listOf("event_minutes"))
        val show = { ms: Long? -> if (ms == null) "absent" else CaseTime.format(ms, input.date, input.zone) }
        for (event in CaseFile.EVENTS) {
            val actual = r.event(event)
            if (expects(event)) {
                val ok = when (val e = case.expected[event] as EventExpected) {
                    EventExpected.Present -> actual != null
                    EventExpected.Absent -> actual == null
                    is EventExpected.At -> actual != null && Compare.instant(actual, e.instantMs, eventTol, MINUTE)
                }
                if (!ok) fail(event, case.written[event], show(actual), eventWritten)
            }
            val window = "${event}_between"
            if (expects(window)) {
                val w = case.expected[window] as EventWindow
                val shown = actual?.let(Compare::toMinute)
                val slack = (eventTol + Compare.SLACK) * MINUTE
                val ok = shown != null && shown >= w.fromMs - slack && shown <= w.toMs + slack
                if (!ok) {
                    fail(
                        window,
                        case.written[window],
                        if (actual ==
                            null
                        ) {
                            "absent"
                        } else {
                            "${show(actual)} (shown ${CaseTime.format(shown!!, input.date, input.zone)})"
                        },
                        eventWritten
                    )
                }
            }
        }
        number("day_length_minutes", r.dayLengthMs / MINUTE.toDouble())
        if (expects("whole_day") &&
            case.expected["whole_day"] != r.wholeDay.word
        ) {
            fail("whole_day", case.written["whole_day"], r.wholeDay.word, "exact")
        }
        if (expects("order")) {
            @Suppress("UNCHECKED_CAST")
            val names = case.expected["order"] as List<String>
            val times = names.map { r.event(it) }
            val ok = times.all { it != null } && times.zipWithNext().all { (a, b) -> a!! < b!! }
            if (!ok) {
                val actual =
                    names.filter { r.event(it) != null }.sortedBy { r.event(it) } +
                        names.filter { r.event(it) == null }.map { "$it absent" }
                fail("order", case.written["order"], actual, "exact")
            }
        }
    }

    private fun daySteps(r: DayStepsResult) {
        number("day_length_hours", (r.endMs - r.startMs) / HOUR.toDouble())
        if (expects("step_counts")) {
            val expected = expectedItems<Long>("step_counts")
            if (r.stepCounts.size != expected.size) {
                fail("step_counts", case.written["step_counts"], r.stepCounts, "exact")
            } else {
                expected.forEachIndexed { i, e -> if (r.stepCounts[i].toLong() != e) fail("step_counts[$i]", e, r.stepCounts[i], "exact") }
            }
        }
    }

    private fun sunPeriods(input: SunPeriodsInput, r: SunPeriodsResult) {
        val periodsTol = Compare.written("periods", tol, listOf("boundary_minutes", "boundary_seconds", "sliver_minutes"))
        val shown =
            r.periods?.map {
                listOf(CaseTime.format(it.startMs, input.date, input.zone), CaseTime.format(it.endMs, input.date, input.zone))
            }
                ?: "unknown"
        if (expects("periods")) {
            val boundaryMs = (tol["boundary_minutes"]?.let { it * MINUTE } ?: tol["boundary_seconds"]?.let { it * SECOND } ?: 0.0)
            val sliverMs = tol["sliver_minutes"]?.let { it * MINUTE }
            val computed = r.periods
            if (computed == null ||
                !Periods.match(computed, expectedItems("periods"), boundaryMs, sliverMs)
            ) {
                fail("periods", case.written["periods"], shown, periodsTol)
            }
        }
        if (expects("min_period_count")) {
            val count = r.periods?.size
            if (count == null || count < case.expected["min_period_count"] as Long) {
                fail(
                    "min_period_count",
                    case.written["min_period_count"],
                    mapOf("count" to (count ?: "unknown"), "periods" to shown),
                    "exact"
                )
            }
        }
    }

    private fun elevation(input: ElevationInput, r: ElevationResult) {
        val n = input.points.size
        if (r.points.size != n) {
            fail(
                case.expected.keys.first(),
                case.written[case.expected.keys.first()],
                "the calculation gave ${r.points.size} results for $n points",
                "exact"
            )
            return
        }
        perItemNumbers("elevation_m", r.points.map { it.elevationM })
        perItemBools("known", r.points.map { !it.elevationM.isNaN() })
        if (expects("tiles")) {
            val expected = expectedItems<Set<TileKey>>("tiles")
            expected.forEachIndexed { i, e ->
                val actual = r.points[i].tiles
                if (actual == null ||
                    actual != e
                ) {
                    fail(path("tiles", i), writtenItem("tiles", i), actual?.map(::keyText)?.sorted(), "exact")
                }
            }
        }
        if (expects("sample_heights_m")) {
            val actual = r.sampleHeightsM
            if (actual == null) fail("sample_heights_m", case.written["sample_heights_m"], null) else list("sample_heights_m", actual)
        }
        for (field in listOf("fraction_east", "fraction_south")) {
            if (!expects(field)) continue
            val actual = r.points.map { if (field == "fraction_east") it.fractionEast else it.fractionSouth }
            if (actual.any { it == null }) {
                fail(field, case.written[field], null)
            } else {
                perItemNumbers(field, actual.map { it!! })
            }
        }
    }

    private fun horizon(input: HorizonInput, r: HorizonResult) {
        number("eye_m", r.eyeM)
        val fields = listOf("angle_deg", "complete", "lower_deg", "upper_deg").filter(::expects)
        if (fields.isEmpty()) return
        val at = r.azimuths
        if (at == null) {
            fields.forEach { fail(it, case.written[it], "no horizon (the ground height at the observer is unknown, TERR-5)") }
            return
        }
        if (at.size != input.azimuthsDeg!!.size) {
            fields.forEach { fail(it, case.written[it], "the calculation gave ${at.size} azimuths for ${input.azimuthsDeg.size}") }
            return
        }
        // README 3.7: the angle is the horizon of TERR-4; for an incomplete azimuth its lower bound (TERR-5).
        perItemNumbers("angle_deg", at.map { it.lowerDeg })
        perItemBools("complete", at.map { it.complete })
        perItemNumbers("lower_deg", at.map { it.lowerDeg })
        perItemNumbers("upper_deg", at.map { it.upperDeg })
    }

    private fun pointState(r: PointStateResult) {
        val expected = expectedItems<String>("states")
        val actual = r.states.map(::stateWord)
        if (actual.size != expected.size) {
            fail("states", case.written["states"], actual, "exact")
            return
        }
        expected.forEachIndexed { i, e -> if (actual[i] != e) fail("states[$i]", e, actual[i], "exact") }
    }

    private fun overlay(input: OverlayInput, r: OverlayResult) {
        val cells = r.cells
        val counts = { list: List<OverlayCell> -> list.groupingBy { stateWord(it.state) }.eachCount().toSortedMap() }
        for (field in listOf("centre_cell", "all_cells", "known_cells")) {
            if (!expects(field)) continue
            val expected = case.expected[field] as String
            val checked = when (field) {
                "centre_cell" -> cells.filter { contains(it, input.centre) }
                "known_cells" -> cells.filter { it.groundKnown != false }
                else -> cells
            }
            if (checked.isEmpty()) {
                val why = if (field == "centre_cell") "no cell contains the map centre" else "no cell to check (${cells.size} cells)"
                fail(field, expected, why, "exact")
            } else if (checked.any { stateWord(it.state) != expected }) {
                fail(field, expected, counts(checked), "exact")
            }
        }
        if (expects("regions")) {
            @Suppress("UNCHECKED_CAST")
            val regions = case.expected["regions"] as List<RegionExpected>
            val written = case.written["regions"] as List<*>
            val edge = (tol["edge_cells"] ?: 0.0) * input.resolution.cellPt * metresPerPt(input.centre.lat, input.zoom)
            regions.forEachIndexed { i, region ->
                val north = { c: OverlayCell -> (c.sample.lat - input.centre.lat) * SyntheticGround.METRES_PER_DEGREE_NORTH }
                val inside = cells.filter { c ->
                    val n = north(c)
                    (region.northFromM == null || n >= region.northFromM) && (region.northToM == null || n < region.northToM)
                }
                val checked = inside.filter { c ->
                    val n = north(c)
                    listOfNotNull(region.northFromM, region.northToM).none { abs(n - it) <= edge }
                }
                val wrong = checked.filter { stateWord(it.state) != region.state }
                if (checked.isEmpty() || wrong.isNotEmpty()) {
                    val actual = linkedMapOf<String, Any?>(
                        "cells checked" to checked.size,
                        "cells of another state" to wrong.size,
                        "states" to counts(checked),
                        "first others" to wrong.take(5).map { mapOf("n_m" to north(it), "state" to stateWord(it.state)) }
                    )
                    fail("regions[$i]", written[i], actual, Compare.written("regions", tol, listOf("edge_cells")))
                }
            }
        }
        if (expects("min_point_agreement_percent")) {
            val expected = case.expected["min_point_agreement_percent"] as Double
            if (cells.isEmpty() || cells.any { it.pointState == null }) {
                fail("min_point_agreement_percent", case.written["min_point_agreement_percent"], null, "exact")
            } else {
                val share = cells.count { it.state == it.pointState } * 100.0 / cells.size
                if (share < expected - Compare.SLACK) {
                    fail(
                        "min_point_agreement_percent",
                        case.written["min_point_agreement_percent"],
                        mapOf(
                            "percent" to share,
                            "cells" to cells.size
                        ),
                        "exact"
                    )
                }
            }
        }
        if (expects("shade5_tiles_only")) {
            val noTile = tilesRead.isEmpty()
            if (case.expected["shade5_tiles_only"] != noTile) {
                fail(
                    "shade5_tiles_only",
                    case.written["shade5_tiles_only"],
                    mapOf("value" to noTile, "tiles read" to tilesRead.size),
                    "exact"
                )
            }
        }
    }

    /** Whether the cell contains [p], its edges included (README 3.10: a centre on a shared edge is in every cell that contains it). */
    private fun contains(c: OverlayCell, p: LatLon): Boolean {
        if (p.lat < c.south - EDGE_DEG || p.lat > c.north + EDGE_DEG) return false
        return listOf(p.lon, p.lon + 360.0, p.lon - 360.0).any { it >= c.west - EDGE_DEG && it <= c.east + EDGE_DEG }
    }

    /** EARTH-4: one pt at latitude φ covers 2π · R · cos φ / (512 · 2^z) on the ground. */
    private fun metresPerPt(latDeg: Double, zoom: Double) =
        2 * PI * SyntheticGround.R * cos(Math.toRadians(latDeg)) / (512.0 * 2.0.pow(zoom))

    private fun mapScale(input: MapScaleInput, r: MapScaleResult) {
        number("m_per_pt", r.metresPerPt)
        // README 3.11: width_km is width_pt × m_per_pt / 1000.
        number("width_km", input.widthPt * r.metresPerPt / 1000.0)
    }

    private fun wgs84ToLv95(r: Wgs84ToLv95Result) {
        if (!sameCount(case.expected.keys.first(), r.points.size, null)) return
        perItemNumbers("e_m", r.points.map { it.eastM })
        perItemNumbers("n_m", r.points.map { it.northM })
        perItemBools("defined", r.points.map { it.defined })
    }

    private fun lv95ToWgs84(r: Lv95ToWgs84Result) {
        number("lat", r.position.lat)
        number("lon", r.position.lon)
    }

    private fun text(r: CoordinateTextResult) {
        if (expects("text") && case.expected["text"] != r.text) fail("text", case.written["text"], r.text, "exact")
    }

    private fun coordinateSearch(r: CoordinateSearchResult) {
        val expected = expectedItems<LatLon>("positions")
        val written = case.written["positions"] as List<*>
        val t = Tolerance.Absolute(tol["positions"] ?: 0.0)
        val tw = Compare.written("positions", tol, listOf("positions"))
        if (r.positions.size != expected.size) {
            fail("positions", written, r.positions.map { it?.let { p -> listOf(p.lat, p.lon) } ?: "not coordinates" }, tw)
            return
        }
        expected.forEachIndexed { i, e ->
            val a = r.positions[i]
            if (a == null) {
                fail("positions[$i]", written[i], "not read as coordinates: searched as a name (FIND-6)", tw)
            } else if (!Compare.number(a.lat, e.lat, t) || !Compare.number(a.lon, e.lon, t)) {
                fail("positions[$i]", written[i], listOf(a.lat, a.lon), tw)
            }
        }
    }

    companion object {
        const val SECOND = 1_000L
        const val MINUTE = 60_000L
        const val HOUR = 3_600_000L

        /** A centre on a cell's edge is on it within this many degrees (about 0.1 mm): the cells' bounds are computed in floating point. */
        const val EDGE_DEG = 1e-9

        fun keyText(k: TileKey) = "${k.z}/${k.x}/${k.y}"
    }
}

/**
 * The matching of sun periods of README 3.4: the same number of periods, each boundary within the
 * boundary tolerance; with a sliver allowance s, also when the lists can be made to match by
 * removing, in either list and any number of times, a period shorter than s, or joining two
 * consecutive periods whose gap is shorter than s (LIGHT-3). Every combination is tried.
 */
object Periods {
    /** More variants than this means a list that no case writes: the match stops with an error rather than run without end. */
    const val MAX_VARIANTS = 100_000

    fun match(computed: List<Period>, expected: List<Period>, boundaryMs: Double, sliverMs: Double?): Boolean {
        if (strict(computed, expected, boundaryMs)) return true
        if (sliverMs == null) return false
        val ours = variants(computed, sliverMs)
        val theirs = variants(expected, sliverMs)
        return ours.any { a -> theirs.any { b -> strict(a, b, boundaryMs) } }
    }

    /** The same number of periods, the i-th's start and end each within [boundaryMs] of the other's. */
    fun strict(a: List<Period>, b: List<Period>, boundaryMs: Double): Boolean {
        if (a.size != b.size) return false
        val within = { x: Long, y: Long -> abs(x - y).toDouble() <= boundaryMs + Compare.SLACK * KindChecks.MINUTE }
        return a.indices.all { within(a[it].startMs, b[it].startMs) && within(a[it].endMs, b[it].endMs) }
    }

    /** Every list that the two steps of README 3.4 reach from [list], [list] itself included. */
    fun variants(list: List<Period>, sliverMs: Double): Set<List<Period>> {
        val seen = LinkedHashSet<List<Period>>()
        val queue = ArrayDeque<List<Period>>()
        seen += list
        queue += list
        while (queue.isNotEmpty()) {
            val l = queue.removeFirst()
            val next = ArrayList<List<Period>>()
            for (i in l.indices) {
                if (l[i].endMs - l[i].startMs < sliverMs) next += l.filterIndexed { j, _ -> j != i }
            }
            for (i in 0 until l.size - 1) {
                if (l[i + 1].startMs - l[i].endMs < sliverMs) {
                    next += l.subList(0, i) + Period(l[i].startMs, l[i + 1].endMs) + l.subList(i + 2, l.size)
                }
            }
            for (v in next) {
                if (seen.add(v)) {
                    check(seen.size <= MAX_VARIANTS) { "more than $MAX_VARIANTS ways to join and drop the ${list.size} periods" }
                    queue += v
                }
            }
        }
        return seen
    }
}
