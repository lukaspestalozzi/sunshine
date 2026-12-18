package sunshine.core

import kotlin.math.abs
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
// the sun's elevation (near its transits) into pieces on which it only rises or only sets, and each
// threshold is crossed at most once on a piece, where a bracketing search finds it to well below a
// second. No search goes beyond the day. The searches take some 60 elevations a day (emulator
// round 7: the 10-minute sampling and bisections of before took some 280, too slow for BUDGET-4's
// 5 ms on a busy device).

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
    val elevation = Elevation(p)
    val bounds = monotonicPieces(day.startMs, day.endMs, elevation)
    // The elevation at each bound, read once for both thresholds.
    val atBounds = DoubleArray(bounds.size) { elevation.at(bounds[it]) }
    val horizon = crossings(bounds, atBounds, HORIZON_DEG, elevation)
    val civil = crossings(bounds, atBounds, CIVIL_DEG, elevation)
    val sunrise = horizon.firstOrNull { it.rising }?.atMs
    val sunset = horizon.firstOrNull { !it.rising }?.atMs
    // The time above the horizon: from the state at the day's start, switched at each crossing.
    var above = aboveHorizon(atBounds[0])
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

/** Bisection stops below this width. */
private const val PRECISION_MS = 50L

/** The least half width of the window around a transit in which the extreme of the elevation is sought. */
private const val TRANSIT_WINDOW_MS = 10L * MINUTE_MS

/** The greatest such half width: the windows of the two transits, 12 h apart, then cover the whole day. */
private const val MAX_TRANSIT_WINDOW_MS = 6L * 60L * MINUTE_MS

/** The geometric elevation of the sun's centre at one position, at any instant (no boxing on the way). */
private class Elevation(p: LatLon) {
    val latDeg = p.lat
    private val sinPhi = sin(Math.toRadians(p.lat))
    private val cosPhi = cos(Math.toRadians(p.lat))
    private val lon = p.lon

    fun at(instantMs: Long): Double {
        val s = solarTerms(instantMs)
        val hourAngle = Math.toRadians(hourAngleDeg(instantMs, s))
        val sinElevation = sinPhi * sin(s.declination) + cosPhi * cos(s.declination) * cos(hourAngle)
        return Math.toDegrees(asin(sinElevation.coerceIn(-1.0, 1.0)))
    }

    /** The hour angle in degrees, 0 at the upper transit (NOAA, time zone 0). */
    fun hourAngleDeg(instantMs: Long, s: SolarTerms = solarTerms(instantMs)): Double {
        val utcMinutes = Math.floorMod(instantMs, DAY_MS).toDouble() / MINUTE_MS
        return (utcMinutes + s.equationOfTimeMin + 4.0 * lon) / 4.0 - 180.0
    }

    /**
     * The transit nearest [nearMs] at which the hour angle is [targetDeg] (0: upper, 180: lower),
     * to well below a second: the hour angle grows by 0.25° a minute, the equation of time changes
     * by less than a minute a day.
     */
    fun transit(nearMs: Long, targetDeg: Double): Long {
        var t = nearMs
        repeat(2) {
            val off = wrap180(hourAngleDeg(t) - targetDeg)
            t -= Math.round(off * 4.0 * MINUTE_MS)
        }
        return t
    }
}

/** An angle in degrees brought into (−180, 180]. */
private fun wrap180(deg: Double): Double {
    val d = normalizeDegrees(deg)
    return if (d > 180.0) d - 360.0 else d
}

/** A crossing of a threshold: when, and whether the sun rises through it. */
private class Crossing(val atMs: Long, val rising: Boolean)

/**
 * The window [startMs, endMs) cut at the extremes of the elevation, as the instants that bound the
 * pieces, in order, from [startMs] to [endMs]: on each piece the elevation only rises or only sets.
 *
 * The extremes lie near the sun's transits (upper: highest, lower: lowest), off them only by the
 * change of the declination during the day: by about 14 s × (|tan φ| + 0.44) at most. Each is sought
 * in a window around its transit ([TRANSIT_WINDOW_MS], wider towards the poles, up to 6 h, where
 * the two windows cover the whole day) by Brent's search for an extreme. A bound where the
 * elevation has no extreme (an end of a window) only cuts a piece that rises or sets into two.
 */
private fun monotonicPieces(startMs: Long, endMs: Long, elevation: Elevation): LongArray {
    val tanPhi = abs(tan(Math.toRadians(elevation.latDeg)))
    val half = if (tanPhi.isFinite()) {
        maxOf(TRANSIT_WINDOW_MS, Math.round((60.0 + 20.0 * (tanPhi + 1.0)) * 1_000.0)).coerceAtMost(MAX_TRANSIT_WINDOW_MS)
    } else {
        MAX_TRANSIT_WINDOW_MS
    }
    val found = LongArray(8)
    var n = 0
    for (target in doubleArrayOf(0.0, 180.0)) {
        val nearest = elevation.transit(startMs, target)
        for (k in -1..2) {
            val centre = nearest + k * DAY_MS
            if (centre + half <= startMs || centre - half >= endMs) continue
            val extreme = extremeNear(centre - half, centre + half, maximum = target == 0.0, elevation)
            if (extreme > startMs && extreme < endMs) found[n++] = extreme
        }
    }
    found.sort(0, n)
    val bounds = LongArray(n + 2)
    var m = 0
    bounds[m++] = startMs
    for (i in 0 until n) {
        if (found[i] - bounds[m - 1] > PRECISION_MS && endMs - found[i] > PRECISION_MS) bounds[m++] = found[i]
    }
    bounds[m++] = endMs
    return bounds.copyOf(m)
}

/**
 * The instant of the maximum (or minimum) of the elevation within [a, b], to well below a second,
 * by Brent's search (parabolic steps, golden-section steps where a parabola does not help).
 */
private fun extremeNear(a: Long, b: Long, maximum: Boolean, elevation: Elevation): Long {
    val sign = if (maximum) -1.0 else 1.0
    val golden = (3.0 - sqrt(5.0)) / 2.0
    val tol = PRECISION_MS / 4.0
    var lo = a.toDouble()
    var hi = b.toDouble()
    var x = lo + golden * (hi - lo)
    var w = x
    var v = x
    var fx = sign * elevation.at(Math.round(x))
    var fw = fx
    var fv = fx
    var d = 0.0
    var e = 0.0
    while (true) {
        val mid = 0.5 * (lo + hi)
        if (abs(x - mid) <= 2.0 * tol - 0.5 * (hi - lo)) break
        var parabolic = false
        if (abs(e) > tol) {
            val r = (x - w) * (fx - fv)
            var q = (x - v) * (fx - fw)
            var p = (x - v) * q - (x - w) * r
            q = 2.0 * (q - r)
            if (q > 0.0) p = -p else q = -q
            val before = e
            e = d
            if (abs(p) < abs(0.5 * q * before) && p > q * (lo - x) && p < q * (hi - x)) {
                d = p / q
                val u = x + d
                if (u - lo < 2.0 * tol || hi - u < 2.0 * tol) d = if (mid >= x) tol else -tol
                parabolic = true
            }
        }
        if (!parabolic) {
            e = if (x >= mid) lo - x else hi - x
            d = golden * e
        }
        val u = if (abs(d) >= tol) x + d else x + (if (d >= 0.0) tol else -tol)
        val fu = sign * elevation.at(Math.round(u))
        if (fu <= fx) {
            if (u >= x) lo = x else hi = x
            v = w
            fv = fw
            w = x
            fw = fx
            x = u
            fx = fu
        } else {
            if (u < x) lo = u else hi = u
            if (fu <= fw || w == x) {
                v = w
                fv = fw
                w = u
                fw = fu
            } else if (fu <= fv || v == x || v == w) {
                v = u
                fv = fu
            }
        }
    }
    return Math.round(x)
}

/**
 * The crossings of [threshold] on the pieces between [bounds] (with the elevation [atBounds] at
 * each), in order. On a rising piece the sun rises through the threshold where it goes from below
 * to at or above it; on a setting piece it sets through it where it goes from at or above to
 * below. A crossing at the window's end belongs to the next day.
 */
private fun crossings(bounds: LongArray, atBounds: DoubleArray, threshold: Double, elevation: Elevation): List<Crossing> {
    val out = ArrayList<Crossing>(2)
    val end = bounds[bounds.size - 1]
    for (i in 0 until bounds.size - 1) {
        val fa = atBounds[i] - threshold
        val fb = atBounds[i + 1] - threshold
        val rising = fa < 0.0 && fb >= 0.0
        val setting = fa >= 0.0 && fb < 0.0
        if (!rising && !setting) continue
        val at = crossingOn(bounds[i], bounds[i + 1], fa, fb, rising, threshold, elevation)
        if (at < end) out += Crossing(at, rising)
    }
    return out
}

/**
 * The first instant on [a, b] at which the state is that of b's side, to [PRECISION_MS]: the
 * Illinois variant of the false position, which keeps the crossing between two instants of both
 * sides, with a bisection where the bracket shrinks too slowly.
 */
private fun crossingOn(a: Long, b: Long, fa: Double, fb: Double, rising: Boolean, threshold: Double, elevation: Elevation): Long {
    var lo = a
    var hi = b
    var flo = fa
    var fhi = fb
    var side = 0
    var steps = 0
    var width = hi - lo
    var bisect = false
    while (hi - lo > PRECISION_MS) {
        val m = if (bisect) {
            lo + (hi - lo) / 2
        } else {
            (lo + Math.round((hi - lo) * (flo / (flo - fhi)))).coerceIn(lo + 1, hi - 1)
        }
        val fm = elevation.at(m) - threshold
        if ((fm >= 0.0) == rising) {
            hi = m
            fhi = fm
            if (side == 1) flo *= 0.5
            side = 1
        } else {
            lo = m
            flo = fm
            if (side == -1) fhi *= 0.5
            side = -1
        }
        // Every third step the bracket must have halved at least, else the next step bisects.
        if (++steps % 3 == 0) {
            bisect = hi - lo > width / 2
            width = hi - lo
        } else {
            bisect = false
        }
    }
    return hi
}
