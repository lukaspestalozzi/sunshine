package sunshine.harness.cases

import kotlin.math.abs

/**
 * One value of a case that failed (DX-5; `docs/test-report.md`, a case's `values`): [field] names
 * the value in `[expected]`, with an index where a list's element failed (`periods[0]`,
 * `elevation_m[2]`); [expected] as the case writes it; [actual] as computed, null when it could not
 * be computed; [tolerance] as the case gives it for the field, `"exact"` when it gives none.
 */
data class ValueFailure(val field: String, val expected: Any?, val actual: Any?, val tolerance: Any?) {
    override fun toString() = "$field: expected ${Json.write(expected)}, actual ${Json.write(actual)}, tolerance ${Json.write(tolerance)}"

    /** The entry of the report part (`docs/test-report.md`). */
    fun entry(): Map<String, Any?> = linkedMapOf("field" to field, "expected" to expected, "actual" to actual, "tolerance" to tolerance)
}

/** The tolerance forms of README 2.7 for one numeric field, in the field's unit. */
sealed interface Tolerance {
    /** |computed − expected| ≤ t; t = 0 where the case gives none ("exact"). */
    data class Absolute(val t: Double) : Tolerance

    /** expected − below ≤ computed ≤ expected + above (`<field>_below`, `<field>_above`). */
    data class Asymmetric(val below: Double, val above: Double) : Tolerance

    /** |computed − expected| ≤ |expected| × p / 100 (`<field>_percent`). */
    data class Percent(val p: Double) : Tolerance
}

/**
 * The comparisons of `spec/cases/README.md` 2.7, the case's own tolerance and no other (QA-4).
 * Trust-critical (QA-8). Every numeric comparison allows a further 10⁻⁹ of the field's unit, for
 * binary floating point only; nothing else is added.
 */
object Compare {
    /** The 10⁻⁹ of the field's unit of README 2.7. */
    const val SLACK = 1e-9

    /** The tolerance of [field] from the case's `[tolerance]` (README 2.7); `CaseFile` has refused two forms at once. */
    fun tolerance(field: String, tolerances: Map<String, Double>): Tolerance {
        tolerances[field]?.let { return Tolerance.Absolute(it) }
        tolerances["${field}_percent"]?.let { return Tolerance.Percent(it) }
        val below = tolerances["${field}_below"]
        val above = tolerances["${field}_above"]
        if (below != null || above != null) return Tolerance.Asymmetric(below ?: 0.0, above ?: 0.0)
        return Tolerance.Absolute(0.0)
    }

    /**
     * The tolerance of a field as the case gives it, for the report: the number of `<field>`, else
     * an object of the entries in [keys] (by default the field's forms) that the case gives, else
     * `"exact"`.
     */
    fun written(field: String, tolerances: Map<String, Double>, keys: List<String> = forms(field)): Any {
        val given = keys.filter { it in tolerances }
        return when {
            given.isEmpty() -> "exact"
            given == listOf(field) -> tolerances.getValue(field)
            else -> given.associateWith { tolerances.getValue(it) }
        }
    }

    private fun forms(field: String) = listOf(field, "${field}_below", "${field}_above", "${field}_percent")

    /** The difference computed − expected of two azimuths, taken around the circle, in (−180°, 180°]. */
    fun aroundTheCircle(computed: Double, expected: Double): Double {
        val d = (computed - expected).mod(360.0)
        return if (d > 180.0) d - 360.0 else d
    }

    /** Whether [computed] passes against [expected] within [tolerance]; azimuths with [circular]. NaN never passes. */
    fun number(computed: Double, expected: Double, tolerance: Tolerance, circular: Boolean = false): Boolean {
        if (computed.isNaN() || expected.isNaN()) return false
        val d = if (circular) aroundTheCircle(computed, expected) else computed - expected
        return when (tolerance) {
            is Tolerance.Absolute -> abs(d) <= tolerance.t + SLACK
            is Tolerance.Asymmetric -> -tolerance.below - SLACK <= d && d <= tolerance.above + SLACK
            is Tolerance.Percent -> abs(d) <= abs(expected) * tolerance.p / 100.0 + SLACK
        }
    }

    /** Whether two instants lie within [tolerance] units of [unitMs] ms of each other (README 2.7: times as instants). */
    fun instant(computedMs: Long, expectedMs: Long, tolerance: Double, unitMs: Long): Boolean =
        abs(computedMs - expectedMs).toDouble() <= (tolerance + SLACK) * unitMs

    /** An instant rounded to the nearest minute, an exact half up, as the app shows times (SPEC 0.2). */
    fun toMinute(instantMs: Long): Long = Math.floorDiv(instantMs + 30_000L, 60_000L) * 60_000L
}
