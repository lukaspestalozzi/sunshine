package sunshine.core

import kotlin.math.abs

// Coordinates typed into the search field (FIND-6; design D4.1). Signatures by package 04;
// package 16 writes the body.

// The type of its answer, ParsedCoords, is declared in Coords.kt: ktlint's rule standard:filename
// would name a file that holds one class after the class.

/**
 * The position that [text] names as coordinates in any format of FIND-6, or null when it names
 * none, so that the search looks it up as a name:
 *
 * - **Swiss LV95**: two 7-digit numbers, with or without `'` (or `’`) between the groups of three
 *   digits, separated by a comma or spaces, in either order: the one that starts with 2 is the
 *   easting, the one that starts with 1 the northing. Converted with swisstopo's approximate
 *   formulas; outside LV95's area of use (EARTH-5) it is a name.
 * - **Decimal degrees**: two numbers, separated by a comma or spaces, each optionally followed by
 *   `°`. Either both carry a hemisphere letter (`N`, `S`, `E`, `W`, before or after the number,
 *   and then in either order) and no sign, or neither does: then they are latitude and longitude,
 *   in that order, with optional signs.
 * - **Degrees, minutes, seconds**: `46°41′10.7″ N`, with a hemisphere letter on both values, in
 *   either order; minutes are marked with `′`, `'` or `’`, seconds with `″`, `"` or `”`. Seconds
 *   may be left out (then the minutes may have decimals).
 *
 * A latitude beyond the map's limit (EARTH-2), a longitude beyond ±180°, minutes or seconds of 60 or
 * more, and two latitudes or two longitudes make the text a name. Letters may be lower case.
 *
 * The title of the result repeats the typed values in their own format (FIND-6): it is the typed
 * text, trimmed, with each run of whitespace as one space.
 */
fun parseCoords(text: String): ParsedCoords? {
    val title = collapseWhitespace(text)
    if (title.isEmpty() || title.length > MAX_COORDS_LENGTH) return null
    val marks = normalizeMarks(title)
    val position = parseLv95(marks) ?: parseDegrees(marks) ?: return null
    return ParsedCoords(position, title)
}

/** The longest text that can still be coordinates; a longer one is a name without a closer look. */
private const val MAX_COORDS_LENGTH = 80

/** The text trimmed, with each run of whitespace (any Unicode space) as one space. */
internal fun collapseWhitespace(text: String): String {
    val out = StringBuilder(text.length)
    var space = false
    for (c in text) {
        if (c.isWhitespace()) {
            space = out.isNotEmpty()
        } else {
            if (space) out.append(' ')
            space = false
            out.append(c)
        }
    }
    return out.toString()
}

/** The marks of FIND-6 brought to ASCII: `′` and `’` to `'`, `″` and `”` to `"`; `−` to `-`. */
private fun normalizeMarks(text: String): String {
    val out = CharArray(text.length)
    for (i in text.indices) {
        out[i] = when (val c = text[i]) {
            PRIME, RIGHT_SINGLE_QUOTE -> '\''
            DOUBLE_PRIME, RIGHT_DOUBLE_QUOTE -> '"'
            MINUS_SIGN -> '-'
            else -> c
        }
    }
    return String(out)
}

private const val RIGHT_SINGLE_QUOTE = '’'
private const val RIGHT_DOUBLE_QUOTE = '”'
private const val MINUS_SIGN = '−'

// --- Swiss LV95 --------------------------------------------------------------------------------------

/** A 7-digit number with or without `'` between its groups: `2632479`, `2'632'479`. */
private const val LV95_NUMBER = "(\\d'?\\d{3}'?\\d{3})"

private val LV95 = Regex("^$LV95_NUMBER(?: ?, ?| )$LV95_NUMBER$")

private fun parseLv95(text: String): LatLon? {
    val m = LV95.matchEntire(text) ?: return null
    val a = m.groupValues[1].replace("'", "")
    val b = m.groupValues[2].replace("'", "")
    // FIND-6: either order. In the area of use an easting starts with 2 and a northing with 1.
    val (east, north) = when {
        a[0] == '2' && b[0] == '1' -> a to b
        a[0] == '1' && b[0] == '2' -> b to a
        else -> return null
    }
    val p = lv95ToWgs84(east.toDouble(), north.toDouble())
    return if (inLv95Area(p)) p else null
}

// --- Degrees -------------------------------------------------------------------------------------------

/** One value of a pair as typed: its number in degrees (unsigned), its sign, its hemisphere letter. */
private class TypedValue(val degrees: Double, val negative: Boolean, val signed: Boolean, val letter: Char?, val minutes: Boolean)

/** A small reader over the text, one value at a time. */
private class CoordsReader(val s: String) {
    var i = 0

    fun skipSpace() {
        while (i < s.length && s[i] == ' ') i++
    }

    fun peek(): Char? = if (i < s.length) s[i] else null

    fun take(c: Char): Boolean {
        if (peek() != c) return false
        i++
        return true
    }

    /** A hemisphere letter that stands on its own (not the start of a word). */
    fun letter(): Char? {
        val c = peek()?.uppercaseChar() ?: return null
        if (c != 'N' && c != 'S' && c != 'E' && c != 'W') return null
        val next = if (i + 1 < s.length) s[i + 1] else null
        if (next != null && next.isLetter()) return null
        i++
        return c
    }

    /** An unsigned number: digits with an optional fraction (`46`, `46.6863`, `.5`); null when there is none. */
    fun number(): String? {
        val start = i
        while (i < s.length && s[i].isAsciiDigit()) i++
        if (i + 1 < s.length && s[i] == '.' && s[i + 1].isAsciiDigit()) {
            i++
            while (i < s.length && s[i].isAsciiDigit()) i++
        }
        return if (i == start) null else s.substring(start, i)
    }

    /** One value: `[letter] [sign] number [° [minutes ' [seconds "]]] [letter]`; null when the text holds none here. */
    fun value(): TypedValue? {
        skipSpace()
        val before = letter()
        if (before != null) skipSpace()
        var negative = false
        var signed = false
        when (peek()) {
            '-' -> {
                negative = true
                signed = true
                i++
            }

            '+' -> {
                signed = true
                i++
            }
        }
        val degrees = number() ?: return null
        skipSpace()
        var value = degrees.toDouble()
        var minutes = false
        if (take(DEGREE)) {
            val mark = i
            skipSpace()
            val m = number()
            skipSpace()
            if (m != null && take('\'')) {
                // Degrees with minutes are whole degrees (FIND-6: degrees-minutes-seconds).
                if (!isWhole(degrees)) return null
                minutes = true
                val mValue = m.toDouble()
                if (mValue >= 60.0) return null
                value += mValue / 60.0
                val secondsMark = i
                skipSpace()
                val sec = number()
                skipSpace()
                if (sec != null && take('"')) {
                    if (!isWhole(m)) return null
                    val sValue = sec.toDouble()
                    if (sValue >= 60.0) return null
                    value += sValue / 3600.0
                } else {
                    i = secondsMark
                }
            } else {
                i = mark
            }
        }
        skipSpace()
        val after = if (before == null) letter() else null
        return TypedValue(value, negative, signed, before ?: after, minutes)
    }
}

private fun Char.isAsciiDigit() = this in '0'..'9'

private fun isWhole(number: String) = number.indexOf('.') < 0

private fun parseDegrees(text: String): LatLon? {
    val r = CoordsReader(text)
    val first = r.value() ?: return null
    // The two values stand apart: a comma, a space, or the first ends with a mark or a letter
    // (`46.78.0` and `46.7-8.0` are no pair of coordinates).
    val last = text[r.i - 1]
    r.skipSpace()
    val comma = r.take(',')
    if (!comma && (last.isAsciiDigit() || last == '.')) return null
    val second = r.value() ?: return null
    r.skipSpace()
    if (r.i != text.length) return null
    val lettered = first.letter != null
    if (lettered != (second.letter != null)) return null
    val lat: Double
    val lon: Double
    if (lettered) {
        // FIND-6: hemisphere letters, no sign; the letters say which value is which.
        if (first.signed || second.signed) return null
        val a = first.letter!!
        val b = second.letter!!
        val latValue: TypedValue
        val lonValue: TypedValue
        when {
            isLatitudeLetter(a) && !isLatitudeLetter(b) -> {
                latValue = first
                lonValue = second
            }

            !isLatitudeLetter(a) && isLatitudeLetter(b) -> {
                latValue = second
                lonValue = first
            }

            else -> return null
        }
        lat = if (latValue.letter == 'S') -latValue.degrees else latValue.degrees
        lon = if (lonValue.letter == 'W') -lonValue.degrees else lonValue.degrees
    } else {
        // Degrees, minutes and seconds come with hemisphere letters only (FIND-6).
        if (first.minutes || second.minutes) return null
        lat = if (first.negative) -first.degrees else first.degrees
        lon = if (second.negative) -second.degrees else second.degrees
    }
    if (lat.isNaN() || lon.isNaN() || abs(lat) > MAX_LATITUDE || abs(lon) > 180.0) return null
    return LatLon(lat, lon)
}

private fun isLatitudeLetter(c: Char) = c == 'N' || c == 'S'
