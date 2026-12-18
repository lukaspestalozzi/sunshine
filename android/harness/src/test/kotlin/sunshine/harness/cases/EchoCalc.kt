package sunshine.harness.cases

import sunshine.core.LatLon
import sunshine.core.SunState

/**
 * A calculation for the runner's own tests: it answers each case with a result that holds exactly
 * the case's expected values, so that every approved case must pass through `KindChecks`. A case
 * that fails with it shows a derivation of `KindChecks` that does not read a field as README
 * section 3 defines it. It knows nothing of the sun or the terrain and is never the app's code.
 */
object EchoCalc {
    private const val MINUTE = 60_000L

    fun calc(): Calc = Calc(
        sunPosition = { _, env -> sunPosition(env.case) },
        sunEvents = { input, env -> sunEvents(input, env.case) },
        daySteps = { input, env -> daySteps(input, env.case) },
        sunPeriods = { input, env -> sunPeriods(input, env.case) },
        terrariumDecode = { _, env -> TerrariumDecodeResult(doubles(env.case, "heights_m")!!) },
        elevation = { input, env -> elevation(input, env.case) },
        horizon = { input, env -> horizon(input, env.case) },
        heightBound = { _, env -> HeightBoundResult(doubles(env.case, "height_bound_m")!!) },
        pointState = { _, env -> PointStateResult(strings(env.case, "states")!!.map(::state)) },
        overlay = { input, env -> overlay(input, env.case) },
        mapScale = { input, env -> mapScale(input, env.case) },
        wgs84ToLv95 = { input, env -> wgs84ToLv95(input, env.case) },
        lv95ToWgs84 = { _, env -> Lv95ToWgs84Result(LatLon(env.case.expected["lat"] as Double, env.case.expected["lon"] as Double)) },
        coordinateText = { _, env -> CoordinateTextResult(env.case.expected["text"] as String) },
        coordinateSearch = { _, env -> CoordinateSearchResult((env.case.expected["positions"] as List<*>).map { it as LatLon }) },
        distance = { _, env -> DistanceResult(doubles(env.case, "distances_m")!!) }
    )

    private fun number(case: Case, field: String) = case.expected[field] as Double?

    private fun doubles(case: Case, field: String) = (case.expected[field] as List<*>?)?.map { it as Double }

    private fun strings(case: Case, field: String) = (case.expected[field] as List<*>?)?.map { it as String }

    private fun bools(case: Case, field: String) = (case.expected[field] as List<*>?)?.map { it as Boolean }

    fun state(word: String) = SunState.valueOf(word.uppercase())

    private fun sunPosition(case: Case): SunPositionResult {
        val apparent = number(case, "elevation_deg")
        val geometric = number(case, "geometric_elevation_deg") ?: apparent?.let { it - (number(case, "refraction_deg") ?: 0.0) } ?: 10.0
        val above = case.expected["above_horizon"] as Boolean? ?: (geometric >= -0.833)
        return SunPositionResult(number(case, "azimuth_deg") ?: 180.0, geometric, apparent ?: geometric, above)
    }

    private fun sunEvents(input: SunEventsInput, case: Case): SunEventsResult {
        val start = CaseTime.dayStart(input.date, input.zone)
        val at = CaseFile.EVENTS.mapIndexed { i, event ->
            val window = case.expected["${event}_between"] as EventWindow?
            when (val e = case.expected[event] as EventExpected?) {
                is EventExpected.At -> e.instantMs
                EventExpected.Present -> start + (6L + 4 * i) * 60 * MINUTE
                EventExpected.Absent -> null
                null -> window?.fromMs
            }
        }
        val length = number(case, "day_length_minutes")?.let { (it * MINUTE).toLong() } ?: 0L
        val whole = (case.expected["whole_day"] as String?)?.let { w -> WholeDay.entries.first { it.word == w } } ?: WholeDay.NEITHER
        return SunEventsResult(at[0], at[1], at[2], at[3], length, whole)
    }

    private fun daySteps(input: DayStepsInput, case: Case): DayStepsResult {
        val start = CaseTime.dayStart(input.date, input.zone)
        val end = number(case, "day_length_hours")?.let { start + (it * 60 * MINUTE).toLong() } ?: CaseTime.dayEnd(input.date, input.zone)
        val counts = (case.expected["step_counts"] as List<*>?)?.map { (it as Long).toInt() } ?: input.stepMinutes.map { 0 }
        return DayStepsResult(start, end, counts)
    }

    private fun sunPeriods(input: SunPeriodsInput, case: Case): SunPeriodsResult {
        @Suppress("UNCHECKED_CAST")
        val periods = case.expected["periods"] as List<Period>?
        if (periods != null) return SunPeriodsResult(periods)
        val start = CaseTime.dayStart(input.date, input.zone)
        val count = (case.expected["min_period_count"] as Long).toInt()
        return SunPeriodsResult(List(count) { Period(start + (2L * it + 1) * 60 * MINUTE, start + (2L * it + 2) * 60 * MINUTE) })
    }

    private fun elevation(input: ElevationInput, case: Case): ElevationResult {
        val heights = doubles(case, "elevation_m")
        val known = bools(case, "known")

        @Suppress("UNCHECKED_CAST")
        val tiles = case.expected["tiles"] as List<Set<sunshine.core.TileKey>>?
        val east = doubles(case, "fraction_east")
        val south = doubles(case, "fraction_south")
        val points = input.points.indices.map { i ->
            val h = if (known?.get(i) == false) Double.NaN else heights?.get(i) ?: 0.0
            ElevationAt(h, tiles?.get(i), east?.get(i), south?.get(i))
        }
        return ElevationResult(points, doubles(case, "sample_heights_m"))
    }

    private fun horizon(input: HorizonInput, case: Case): HorizonResult {
        val angle = doubles(case, "angle_deg")
        val lower = doubles(case, "lower_deg")
        val upper = doubles(case, "upper_deg")
        val complete = bools(case, "complete")
        val at = input.azimuthsDeg?.indices?.map { i ->
            val low = angle?.get(i) ?: lower?.get(i) ?: 0.0
            HorizonAt(low, upper?.get(i) ?: low, complete?.get(i) ?: true)
        }
        return HorizonResult(number(case, "eye_m") ?: 0.0, at)
    }

    private fun overlay(input: OverlayInput, case: Case): OverlayResult {
        val c = input.centre
        val dLat = 0.001
        fun cell(state: String, lat: Double) =
            OverlayCell(state(state), lat - dLat, c.lon - dLat, lat + dLat, c.lon + dLat, LatLon(lat, c.lon), true, state(state))

        @Suppress("UNCHECKED_CAST")
        val regions = case.expected["regions"] as List<RegionExpected>?
        if (regions != null) {
            // One cell well inside each region, far from its bounds.
            return OverlayResult(
                regions.map { r ->
                    val n = when {
                        r.northFromM != null && r.northToM != null -> (r.northFromM + r.northToM) / 2
                        r.northFromM != null -> r.northFromM + 5_000.0
                        r.northToM != null -> r.northToM - 5_000.0
                        else -> 0.0
                    }
                    cell(r.state, c.lat + n / SyntheticGround.METRES_PER_DEGREE_NORTH)
                }
            )
        }
        check(case.expected["shade5_tiles_only"] != false) { "the echo reads no tile" }
        val word = listOf("centre_cell", "all_cells", "known_cells").firstNotNullOfOrNull { case.expected[it] as String? } ?: "sun"
        return OverlayResult(listOf(cell(word, c.lat)))
    }

    private fun mapScale(input: MapScaleInput, case: Case): MapScaleResult =
        MapScaleResult(number(case, "m_per_pt") ?: (number(case, "width_km")!! * 1000.0 / input.widthPt))

    private fun wgs84ToLv95(input: Wgs84ToLv95Input, case: Case): Wgs84ToLv95Result {
        val e = doubles(case, "e_m")
        val n = doubles(case, "n_m")
        val defined = bools(case, "defined")
        return Wgs84ToLv95Result(input.points.indices.map { Lv95At(e?.get(it) ?: 0.0, n?.get(it) ?: 0.0, defined?.get(it) ?: true) })
    }
}
