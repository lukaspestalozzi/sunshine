package sunshine.core

import kotlin.math.acos
import kotlin.math.asin
import kotlin.math.atan2
import kotlin.math.cos
import kotlin.math.sin
import kotlin.math.sqrt
import kotlin.math.tan

// The sun (SKY-1 to SKY-4; design D4.1). Signatures by package 04; bodies by package 14.
//
// The position follows NOAA's solar position algorithm (the formulas of NOAA's solar calculator,
// after Meeus, "Astronomical Algorithms"), computed on the device without network (SKY-1). The
// events of a day are found on the day itself (CLOCK-3, SKY-3): the day is cut at the extremes of
// the sun's elevation into pieces on which it only rises or only sets, and each threshold is
// crossed at most once on a piece, where bisection finds it to well below a second. No search
// goes beyond the day.

/** The geometric elevation of the sun's centre at and above which the sun is above the horizon (SKY-3). */
const val HORIZON_DEG = -0.833

/** The geometric elevation of the sun's centre through which civil dawn rises and civil dusk sets (SKY-3). */
const val CIVIL_DEG = -6.0

/** The apparent elevation of the sun's upper edge above that of its centre (SKY-2). */
const val UPPER_EDGE_DEG = 0.266

/** The sun's geometric position at an instant, seen from a position at sea level (SKY-1). */
fun sunPosition(instantMs: Long, p: LatLon): SunPosition {
    val s = solarTerms(instantMs)
    val phi = Math.toRadians(p.lat)
    // True solar time in minutes of the UTC day, the hour angle from it (NOAA, time zone 0).
    val utcMinutes = Math.floorMod(instantMs, DAY_MS).toDouble() / MINUTE_MS
    val trueSolarMinutes = utcMinutes + s.equationOfTimeMin + 4.0 * p.lon
    val hourAngle = Math.toRadians(trueSolarMinutes / 4.0 - 180.0)
    val cosZenith = (sin(phi) * sin(s.declination) + cos(phi) * cos(s.declination) * cos(hourAngle)).coerceIn(-1.0, 1.0)
    val elevation = 90.0 - Math.toDegrees(acos(cosZenith))
    // Azimuth from north, clockwise: atan2 of the east and the north component of the direction.
    val east = -cos(s.declination) * sin(hourAngle)
    val north = sin(s.declination) * cos(phi) - cos(s.declination) * sin(phi) * cos(hourAngle)
    val azimuth = normalizeDegrees(Math.toDegrees(atan2(east, north)))
    return SunPosition(azimuth, elevation)
}

/** The geometric elevation of the sun's centre alone (SKY-1): what the events need. */
fun sunElevation(instantMs: Long, p: LatLon): Double {
    val s = solarTerms(instantMs)
    val phi = Math.toRadians(p.lat)
    val utcMinutes = Math.floorMod(instantMs, DAY_MS).toDouble() / MINUTE_MS
    val hourAngle = Math.toRadians((utcMinutes + s.equationOfTimeMin + 4.0 * p.lon) / 4.0 - 180.0)
    val sinElevation = sin(phi) * sin(s.declination) + cos(phi) * cos(s.declination) * cos(hourAngle)
    return Math.toDegrees(asin(sinElevation.coerceIn(-1.0, 1.0)))
}

/**
 * The apparent elevation of the sun's centre for a geometric elevation h (SKY-2): for h > 0, h plus
 * Sæmundsson's refraction 1.02 / tan(h + 10.3 / (h + 5.11)) arcminutes; for h ≤ 0, h itself.
 */
fun apparentElevation(geometricDeg: Double): Double {
    if (!(geometricDeg > 0.0)) return geometricDeg
    val arcminutes = 1.02 / tan(Math.toRadians(geometricDeg + 10.3 / (geometricDeg + 5.11)))
    return geometricDeg + arcminutes / 60.0
}

/** The apparent elevation of the sun's upper edge: the apparent centre + 0.266° (SKY-2). */
fun upperEdge(geometricDeg: Double): Double = apparentElevation(geometricDeg) + UPPER_EDGE_DEG

/** Whether the sun is above the horizon: its geometric centre at or above −0.833° (SKY-3). */
fun aboveHorizon(geometricDeg: Double): Boolean = geometricDeg >= HORIZON_DEG

/** Where neither sunrise nor sunset occurs within a day: the sun above or below the horizon all day (INFO-9). */
enum class SunAllDay { ABOVE, BELOW }

/**
 * The astronomical events of a day at a position (SKY-3): each instant in ms, null where it does not
 * occur that day; the day length in ms; and, where neither sunrise nor sunset occurs that day,
 * whether the sun is above or below the horizon all day ([allDay], null where one occurs).
 */
data class SunEvents(
    val civilDawnMs: Long?,
    val sunriseMs: Long?,
    val sunsetMs: Long?,
    val civilDuskMs: Long?,
    val dayLengthMs: Long,
    val allDay: SunAllDay? = null
)

/**
 * The sun's events of a day at a position, for sea level without terrain (SKY-3, CLOCK-3): the first
 * civil dawn (the centre rises through −6°), sunrise (rises through −0.833°), sunset (sets through
 * −0.833°) and civil dusk (sets through −6°) within the day's window, and the total time of the
 * window during which the centre is at or above −0.833°.
 */
fun sunEvents(day: Day, p: LatLon): SunEvents {
    val elevation = { t: Long -> sunElevation(t, p) }
    val pieces = monotonicPieces(day.startMs, day.endMs, elevation)
    val horizon = crossings(pieces, HORIZON_DEG, elevation)
    val civil = crossings(pieces, CIVIL_DEG, elevation)
    val sunrise = horizon.firstOrNull { it.rising }?.atMs
    val sunset = horizon.firstOrNull { !it.rising }?.atMs
    // The time above the horizon: from the state at the day's start, switched at each crossing.
    var above = aboveHorizon(elevation(day.startMs))
    var since = day.startMs
    var length = 0L
    for (c in horizon) {
        if (above) length += c.atMs - since
        above = c.rising
        since = c.atMs
    }
    if (above) length += day.endMs - since
    val allDay = when {
        sunrise != null || sunset != null -> null
        length > 0L -> SunAllDay.ABOVE
        else -> SunAllDay.BELOW
    }
    return SunEvents(
        civilDawnMs = civil.firstOrNull { it.rising }?.atMs,
        sunriseMs = sunrise,
        sunsetMs = sunset,
        civilDuskMs = civil.firstOrNull { !it.rising }?.atMs,
        dayLengthMs = length,
        allDay = allDay
    )
}

// --- NOAA's terms ------------------------------------------------------------------------------

private const val DAY_MS = 86_400_000L

/** The terms of NOAA's algorithm that depend on the instant alone: the declination in radians and the equation of time in minutes. */
private class SolarTerms(val declination: Double, val equationOfTimeMin: Double)

private fun solarTerms(instantMs: Long): SolarTerms {
    val julianDay = instantMs / DAY_MS.toDouble() + 2_440_587.5
    val t = (julianDay - 2_451_545.0) / 36_525.0
    val meanLongitude = normalizeDegrees(280.46646 + t * (36_000.76983 + t * 0.0003032))
    val meanAnomaly = 357.52911 + t * (35_999.05029 - 0.0001537 * t)
    val eccentricity = 0.016708634 - t * (0.000042037 + 0.0000001267 * t)
    val m = Math.toRadians(meanAnomaly)
    val centre = sin(m) * (1.914602 - t * (0.004817 + 0.000014 * t)) +
        sin(2.0 * m) * (0.019993 - 0.000101 * t) +
        sin(3.0 * m) * 0.000289
    val trueLongitude = meanLongitude + centre
    val omega = Math.toRadians(125.04 - 1_934.136 * t)
    val apparentLongitude = Math.toRadians(trueLongitude - 0.00569 - 0.00478 * sin(omega))
    val meanObliquity = 23.0 + (26.0 + (21.448 - t * (46.815 + t * (0.00059 - t * 0.001813))) / 60.0) / 60.0
    val obliquity = Math.toRadians(meanObliquity + 0.00256 * cos(omega))
    val declination = asin(sin(obliquity) * sin(apparentLongitude))
    val y = tan(obliquity / 2.0).let { it * it }
    val l0 = Math.toRadians(meanLongitude)
    val equationOfTime = 4.0 * Math.toDegrees(
        y * sin(2.0 * l0) -
            2.0 * eccentricity * sin(m) +
            4.0 * eccentricity * y * sin(m) * cos(2.0 * l0) -
            0.5 * y * y * sin(4.0 * l0) -
            1.25 * eccentricity * eccentricity * sin(2.0 * m)
    )
    return SolarTerms(declination, equationOfTime)
}

// --- Events on the day itself -------------------------------------------------------------------

/** The sampling of the day for its extremes: every 10 min; the sun's elevation has at most two extremes a day, about 12 h apart. */
private const val SAMPLE_MS = 10L * MINUTE_MS

/** Bisection stops below this width. */
private const val PRECISION_MS = 50L

/** A crossing of a threshold: when, and whether the sun rises through it. */
private class Crossing(val atMs: Long, val rising: Boolean)

/**
 * The window [startMs, endMs) cut at the extremes of the elevation, as the instants that bound the
 * pieces, in order, from [startMs] to [endMs]: on each piece the elevation only rises or only sets.
 */
private fun monotonicPieces(startMs: Long, endMs: Long, elevation: (Long) -> Double): List<Long> {
    val times = ArrayList<Long>()
    var t = startMs
    while (t < endMs) {
        times += t
        t += SAMPLE_MS
    }
    times += endMs
    val values = times.map(elevation)
    val bounds = arrayListOf(startMs)
    for (i in 1 until times.size - 1) {
        val before = values[i] - values[i - 1]
        val after = values[i + 1] - values[i]
        if ((before > 0.0 && after <= 0.0) || (before < 0.0 && after >= 0.0)) {
            // An extreme lies between the samples before and after this one.
            val extreme = extremeBetween(times[i - 1], times[i + 1], maximum = before > 0.0, elevation)
            if (extreme > bounds.last() && extreme < endMs) bounds += extreme
        }
    }
    bounds += endMs
    return bounds
}

/** The instant of the maximum (or minimum) of the elevation within [a, b], by golden-section search. */
private fun extremeBetween(a: Long, b: Long, maximum: Boolean, elevation: (Long) -> Double): Long {
    val sign = if (maximum) 1.0 else -1.0
    val f = { t: Double -> sign * elevation(Math.round(t)) }
    val ratio = (sqrt(5.0) - 1.0) / 2.0
    var lo = a.toDouble()
    var hi = b.toDouble()
    var x1 = hi - ratio * (hi - lo)
    var x2 = lo + ratio * (hi - lo)
    var f1 = f(x1)
    var f2 = f(x2)
    while (hi - lo > PRECISION_MS) {
        if (f1 < f2) {
            lo = x1
            x1 = x2
            f1 = f2
            x2 = lo + ratio * (hi - lo)
            f2 = f(x2)
        } else {
            hi = x2
            x2 = x1
            f2 = f1
            x1 = hi - ratio * (hi - lo)
            f1 = f(x1)
        }
    }
    return Math.round((lo + hi) / 2.0)
}

/**
 * The crossings of [threshold] on the pieces, in order. On a rising piece the sun rises through the
 * threshold where it goes from below to at or above it; on a setting piece it sets through it where
 * it goes from at or above to below. A crossing at the window's end belongs to the next day.
 */
private fun crossings(bounds: List<Long>, threshold: Double, elevation: (Long) -> Double): List<Crossing> {
    val out = ArrayList<Crossing>()
    val end = bounds.last()
    for (i in 0 until bounds.size - 1) {
        val a = bounds[i]
        val b = bounds[i + 1]
        val fa = elevation(a) - threshold
        val fb = elevation(b) - threshold
        val rising = fa < 0.0 && fb >= 0.0
        val setting = fa >= 0.0 && fb < 0.0
        if (!rising && !setting) continue
        // The first instant at which the state is that of b's side.
        var lo = a
        var hi = b
        while (hi - lo > PRECISION_MS) {
            val mid = lo + (hi - lo) / 2
            val fm = elevation(mid) - threshold
            if ((fm >= 0.0) == rising) hi = mid else lo = mid
        }
        if (hi < end) out += Crossing(hi, rising)
    }
    return out
}
