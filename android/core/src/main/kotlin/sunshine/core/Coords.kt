package sunshine.core

import java.math.BigDecimal
import java.math.RoundingMode
import kotlin.math.abs

// The coordinate formats (EARTH-5; design D4.1). Signatures by package 04; bodies by package 14.
// Numbers ignore the device's locale (SPEC 0.2, PRIN-7): every digit is written here, never by a
// formatter that reads a locale.

/** The setting `Coordinates` (CFG-1): `Decimal`, `Degrees, minutes, seconds`, `Swiss grid LV95`. */
enum class CoordFormat { DECIMAL, DMS, LV95 }

/** The degree sign of every format (EARTH-5). */
const val DEGREE = '°'

/** The prime of minutes in `Degrees, minutes, seconds` (EARTH-5). */
const val PRIME = '′'

/** The double prime of seconds in `Degrees, minutes, seconds` (EARTH-5). */
const val DOUBLE_PRIME = '″'

/**
 * A position as the app shows it in a format (EARTH-5):
 * - `Decimal`: `46.6863° N, 7.8632° E`, 4 decimals;
 * - `Degrees, minutes, seconds`: `46°49′05.5″ N, 8°13′39.0″ E`, tenths of an arcsecond, with carries;
 * - `Swiss grid LV95`: `2'632'479, 1'170'652`, east and north in whole metres, rounded half up; outside
 *   LV95's area of use ([inLv95Area]) the `Decimal` text instead.
 *
 * Every value is rounded half away from zero (SPEC 0.2), from its shortest decimal form, so that
 * 46.68625 gives 46.6863 as written. The hemisphere letter follows the rounded value; a value that
 * rounds to 0 gets N or E.
 */
fun formatCoords(p: LatLon, format: CoordFormat): String = when (format) {
    CoordFormat.DECIMAL -> decimalText(p)
    CoordFormat.DMS -> "${dmsPart(p.lat, 'N', 'S')}, ${dmsPart(p.lon, 'E', 'W')}"
    CoordFormat.LV95 -> if (inLv95Area(p)) lv95Text(p) else decimalText(p)
}

/** A position read from typed coordinates (FIND-6), with the title that its search result shows. */
data class ParsedCoords(val position: LatLon, val title: String)

private fun decimalText(p: LatLon): String = "${decimalPart(p.lat, 'N', 'S')}, ${decimalPart(p.lon, 'E', 'W')}"

/** One value with 4 decimals, its degree sign and its letter: `46.6863° N`. */
private fun decimalPart(value: Double, positive: Char, negative: Char): String {
    val rounded = BigDecimal.valueOf(abs(value)).setScale(4, RoundingMode.HALF_UP)
    val letter = if (value < 0.0 && rounded.signum() != 0) negative else positive
    return "${rounded.toPlainString()}$DEGREE $letter"
}

/** One value in degrees, minutes and tenths of seconds, with carries: `46°49′05.5″ N`. */
private fun dmsPart(value: Double, positive: Char, negative: Char): String {
    // Whole tenths of an arcsecond, in integer arithmetic: 59.96″ carries into the minutes exactly.
    val tenths = BigDecimal.valueOf(abs(value)).multiply(BigDecimal.valueOf(36_000L)).setScale(0, RoundingMode.HALF_UP).toLong()
    val degrees = tenths / 36_000L
    val minutes = (tenths % 36_000L) / 600L
    val secondTenths = tenths % 600L
    val letter = if (value < 0.0 && tenths != 0L) negative else positive
    return "$degrees$DEGREE${two(minutes)}$PRIME${two(secondTenths / 10L)}.${secondTenths % 10L}$DOUBLE_PRIME $letter"
}

/** `2'632'479, 1'170'652`: LV95 east, north in whole metres, rounded half up (EARTH-5). */
private fun lv95Text(p: LatLon): String {
    val (east, north) = wgs84ToLv95(p)
    return "${swissThousands(roundHalfUp(east))}, ${swissThousands(roundHalfUp(north))}"
}

private fun roundHalfUp(v: Double): Long = BigDecimal(v).setScale(0, RoundingMode.HALF_UP).toLong()

private fun two(n: Long): String = if (n < 10L) "0$n" else n.toString()

/** A whole number with `'` between groups of three digits (SPEC 0.2: the separator of Swiss coordinates). */
fun swissThousands(n: Long): String {
    val digits = abs(n).toString()
    val out = StringBuilder()
    digits.forEachIndexed { i, c ->
        if (i > 0 && (digits.length - i) % 3 == 0) out.append('\'')
        out.append(c)
    }
    return if (n < 0L) "-$out" else out.toString()
}
