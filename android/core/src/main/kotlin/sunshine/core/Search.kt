package sunshine.core

import java.math.BigDecimal
import java.math.RoundingMode
import java.text.Normalizer
import java.util.Locale
import kotlin.math.abs
import kotlin.math.floor
import kotlin.math.ln
import kotlin.math.max
import kotlin.math.min

// The pure parts of place search (FIND-2 to FIND-7, NETW-7, EARTH-6; design D4.4). Signatures by
// package 04; package 16 writes the bodies.

/** Photon's address for a search (SRC-1). */
const val PHOTON_ADDRESS = "https://photon.komoot.io/api/"

/** The results asked of Photon (NETW-7) and the entries the list holds at most (FIND-4). */
const val SEARCH_LIMIT = 10

/**
 * Two entries with the same name, ignoring case and accents, are one when they lie within this
 * distance (FIND-4 allows 200 to 500 m; the website's decision 5 took 300 m, GEN-3).
 */
const val MERGE_DISTANCE_M = 300.0

/** The smallest map zoom at which a chosen result is shown, unless its extent does not fit there (FIND-7). */
const val RESULT_MIN_ZOOM = 13.0

/** The kind, and so the second line, of an entry for typed coordinates (FIND-6). */
const val COORDINATES_KIND = "coordinates"

/** The text that the search sends and saves (FIND-2, NETW-7): trimmed, its whitespace collapsed, in lower case. */
fun normalizeQuery(text: String): String = collapseWhitespace(text).lowercase(Locale.ROOT)

/**
 * The search's bias: the map centre rounded to 0.1°, half up (NETW-7, PRIVACY-2). Half up is
 * towards the larger value, also south and west of zero (−41.25 gives −41.2); the half is that of
 * the value as written (its shortest decimal form), so that 46.65 gives 46.7.
 */
fun roundedBias(center: LatLon): LatLon = LatLon(roundTenthHalfUp(center.lat), roundTenthHalfUp(center.lon))

private fun roundTenthHalfUp(v: Double): Double {
    if (!v.isFinite()) return v
    val tenths = BigDecimal.valueOf(v).movePointRight(1).add(HALF).setScale(0, RoundingMode.FLOOR)
    return tenths.movePointLeft(1).toDouble()
}

private val HALF = BigDecimal("0.5")

/**
 * The address of Photon's request for a text at a bias (NETW-7, SRC-1): the text as NETW-7 sends
 * it ([normalizeQuery]), the bias with one decimal, a limit of [SEARCH_LIMIT] and no language:
 * `https://photon.komoot.io/api/?q=kleine%20scheidegg&lat=46.7&lon=7.9&limit=10`.
 */
fun photonUrl(query: String, bias: LatLon): String {
    val q = percentEncode(normalizeQuery(query))
    return "$PHOTON_ADDRESS?q=$q&lat=${oneDecimal(bias.lat)}&lon=${oneDecimal(bias.lon)}&limit=$SEARCH_LIMIT"
}

private fun oneDecimal(v: Double): String = BigDecimal.valueOf(v).setScale(1, RoundingMode.HALF_UP).toPlainString()

/** A query value in percent-encoding (RFC 3986): the unreserved characters as they are, every other byte of UTF-8 as `%XX`. */
private fun percentEncode(text: String): String {
    val out = StringBuilder()
    for (b in text.toByteArray(Charsets.UTF_8)) {
        val c = b.toInt() and 0xFF
        if ((c in 'a'.code..'z'.code) || (c in 'A'.code..'Z'.code) || (c in '0'.code..'9'.code) || c == '-'.code ||
            c == '.'.code || c == '_'.code || c == '~'.code
        ) {
            out.append(c.toChar())
        } else {
            out.append('%').append(HEX[c shr 4]).append(HEX[c and 0xF])
        }
    }
    return out.toString()
}

private const val HEX = "0123456789ABCDEF"

/** One place of the search's list (FIND-4). */
data class Place(
    val key: String,
    val title: String,
    val kind: String,
    val place: String?,
    val region: String?,
    val countryCode: String?,
    val position: LatLon,
    /** The place's extent as west, south, east, north in degrees, where Photon gives one. */
    val extent: DoubleArray?
)

/**
 * The places of Photon's features, as FIND-4 drops, titles, names the kind of and merges them:
 * [resultsOf], then [mergeSameNames], in Photon's order. [center] is the map centre at the time the
 * page opened (FIND-1); an answer keeps Photon's order (FIND-4), so it decides nothing here.
 */
fun placesOf(features: List<Map<String, Any?>>, @Suppress("UNUSED_PARAMETER") center: LatLon): List<Place> =
    mergeSameNames(resultsOf(features))

/**
 * The results of Photon's features that FIND-4 does not drop, each as a [Place], in Photon's
 * order. A feature is GeoJSON read into maps and lists: `geometry.coordinates` = [lon, lat],
 * `properties` with Photon's `osm_type`, `osm_id`, `osm_key`, `osm_value`, `type`, `name`,
 * `street`, `housenumber`, `city`, `county`, `state`, `countrycode` and `extent` ([west, north,
 * east, south]). Numbers may be any [Number].
 *
 * - Dropped: a result without a name or street (an empty or blank text counts as none), without a
 *   position, or beyond the map's latitude limit (EARTH-2).
 * - Title: the name; without one, the street and house number (`Eigerstrasse 12`), or the street.
 * - Kind: `address` for a house number without a name; `street` for a street, which is a result
 *   that Photon's `type` names `street` or one titled by its street alone; else `osm_value` with
 *   `_` as spaces, or `osm_key` where the value is `yes`.
 * - Place: the city, else the county; region: the state; country code: as Photon gives it.
 * - Key: the map object, `osm_type` and `osm_id` (`N31664302`), once per map object (FIND-5).
 */
fun resultsOf(features: List<Map<String, Any?>>): List<Place> = features.mapNotNull { placeOf(it) }

private fun placeOf(feature: Map<String, Any?>): Place? {
    val properties = feature["properties"] as? Map<*, *> ?: return null
    val coordinates = (feature["geometry"] as? Map<*, *>)?.get("coordinates") as? List<*> ?: return null
    val lon = (coordinates.getOrNull(0) as? Number)?.toDouble() ?: return null
    val lat = (coordinates.getOrNull(1) as? Number)?.toDouble() ?: return null
    if (!lat.isFinite() || !lon.isFinite() || abs(lat) > MAX_LATITUDE) return null
    val name = properties.text("name")
    val street = properties.text("street")
    val number = properties.text("housenumber")
    val title = when {
        name != null -> name
        street == null -> return null
        number != null -> "$street $number"
        else -> street
    }
    val kind = when {
        name == null && number != null -> "address"
        properties.text("type") == "street" || name == null -> "street"
        else -> osmKind(properties.text("osm_key"), properties.text("osm_value"))
    }
    val position = LatLon(lat, if (lon >= -180.0 && lon <= 180.0) lon else normalizeLongitude(lon))
    return Place(
        key = objectKey(properties) ?: "$lat,$lon,$title",
        title = title,
        kind = kind,
        place = properties.text("city") ?: properties.text("county"),
        region = properties.text("state"),
        countryCode = properties.text("countrycode"),
        position = position,
        extent = extentOf(properties["extent"])
    )
}

/** A text property, trimmed; null where it is missing, empty or blank. */
private fun Map<*, *>.text(name: String): String? = (this[name] as? String)?.trim()?.takeIf { it.isNotEmpty() }

private fun osmKind(key: String?, value: String?): String {
    val word = if (value == null || value == "yes") key else value
    return word?.replace('_', ' ') ?: ""
}

private fun objectKey(properties: Map<*, *>): String? {
    val type = properties.text("osm_type") ?: return null
    val id = when (val raw = properties["osm_id"]) {
        is Long, is Int, is Short, is Byte -> raw.toString()
        is Number -> raw.toDouble().takeIf { it.isFinite() && it == floor(it) }?.toLong()?.toString()
        is String -> raw.trim().takeIf { it.isNotEmpty() }
        else -> null
    } ?: return null
    return "$type$id"
}

/** Photon's extent [west, north, east, south] as west, south, east, north. */
private fun extentOf(raw: Any?): DoubleArray? {
    val values = (raw as? List<*>)?.map { (it as? Number)?.toDouble() ?: return null } ?: return null
    if (values.size != 4 || values.any { !it.isFinite() }) return null
    val (west, a, east, b) = values
    return doubleArrayOf(west, min(a, b), east, max(a, b))
}

/**
 * The places with two entries of the same name, ignoring case and accents ([foldTitle]), within
 * [MERGE_DISTANCE_M] made one: the first is kept (FIND-4).
 */
fun mergeSameNames(places: List<Place>): List<Place> {
    val kept = ArrayList<Place>(places.size)
    val folded = ArrayList<String>(places.size)
    for (p in places) {
        val f = foldTitle(p.title)
        val same = kept.indices.any { i -> folded[i] == f && distanceM(kept[i].position, p.position) <= MERGE_DISTANCE_M }
        if (!same) {
            kept += p
            folded += f
        }
    }
    return kept
}

/** The entry for typed coordinates (FIND-6): the typed title, the second line `coordinates`, no extent. */
fun coordinatesPlace(c: ParsedCoords): Place = Place(
    key = COORDINATES_KIND,
    title = c.title,
    kind = COORDINATES_KIND,
    place = null,
    region = null,
    countryCode = null,
    position = c.position,
    extent = null
)

/** A place's second line (FIND-4): `<kind> · <place>, <region>, <country code>`, missing parts left out. */
fun secondLine(p: Place): String {
    val where = listOfNotNull(p.place, p.region, p.countryCode).filter { it.isNotBlank() }.joinToString(", ")
    return when {
        where.isEmpty() -> p.kind
        p.kind.isEmpty() -> where
        else -> "${p.kind} · $where"
    }
}

/**
 * A distance as the list shows it (FIND-4), rounded half up: whole tens of metres while it rounds
 * to less than 1000 m (`170 m`), one decimal of a kilometre while it rounds to less than 10.0 km
 * (`1.0 km`), else whole kilometres (`16 km`).
 */
fun distanceText(metres: Double): String {
    val m = if (metres.isFinite() && metres > 0.0) metres else 0.0
    val tens = floor(m / 10.0 + 0.5).toLong()
    if (tens < 100L) return "${tens * 10L} m"
    val tenthsKm = floor(m / 100.0 + 0.5).toLong()
    if (tenthsKm < 100L) return "${tenthsKm / 10L}.${tenthsKm % 10L} km"
    return "${floor(m / 1000.0 + 0.5).toLong()} km"
}

/**
 * A title without case and accents, for the matching of saved places and the merging of results
 * (FIND-4, FIND-5): decomposed (NFKD), its combining marks dropped, in lower case, letters with a
 * stroke and ligatures written plainly (`ø` → `o`, `ß` → `ss`), and its words (runs of letters and
 * digits) joined by single spaces: `Saint-Luc (VS)` → `saint luc vs`, `Mürren` → `murren`.
 */
fun foldTitle(title: String): String {
    val decomposed = Normalizer.normalize(title, Normalizer.Form.NFKD)
    val out = StringBuilder(decomposed.length)
    var gap = false
    for (c in decomposed) {
        if (Character.getType(c) == Character.NON_SPACING_MARK.toInt()) continue
        val lower = c.lowercaseChar()
        if (!lower.isLetterOrDigit()) {
            gap = true
            continue
        }
        if (gap && out.isNotEmpty()) out.append(' ')
        gap = false
        val plain = PLAIN[lower]
        if (plain != null) out.append(plain) else out.append(lower)
    }
    return out.toString()
}

/** Letters that decomposition leaves as they are, written plainly. */
private val PLAIN: Map<Char, String> = mapOf(
    'ß' to "ss",
    'ø' to "o",
    'æ' to "ae",
    'œ' to "oe",
    'ł' to "l",
    'đ' to "d",
    'ð' to "d",
    'ħ' to "h",
    'ı' to "i",
    'þ' to "th"
)

/** Whether a saved place's folded title ([foldTitle]) matches the typed text (FIND-5). */
fun matchesSaved(foldedTitle: String, typed: String): Boolean = SavedMatcher(typed).matches(foldedTitle)

/**
 * The typed text, folded once, for matching many saved places (FIND-5, BUDGET-4): a saved place
 * matches when every typed word starts a word of its title, in any order, ignoring case and
 * accents. A text without words matches nothing.
 */
class SavedMatcher(typed: String) {
    private val words: List<String> = foldTitle(typed).split(' ').filter { it.isNotEmpty() }.distinct()

    /** Whether the text holds no word, so that nothing matches. */
    val isEmpty: Boolean get() = words.isEmpty()

    /** Whether a saved place's folded title ([foldTitle]) matches. */
    fun matches(foldedTitle: String): Boolean {
        if (words.isEmpty()) return false
        for (w in words) if (!startsAWord(foldedTitle, w)) return false
        return true
    }

    private fun startsAWord(title: String, word: String): Boolean {
        var i = title.indexOf(word)
        while (i >= 0) {
            if (i == 0 || title[i - 1] == ' ') return true
            i = title.indexOf(word, i + 1)
        }
        return false
    }
}

/**
 * The saved places that match the typed text (FIND-5), nearest to [center] first (FIND-4), at most
 * [limit]: indices into [foldedTitles] and [positions], which hold the same places in the same
 * order. Equal distances keep the places' order.
 */
fun nearestMatches(
    foldedTitles: List<String>,
    positions: List<LatLon>,
    typed: String,
    center: LatLon,
    limit: Int = SEARCH_LIMIT
): IntArray {
    require(foldedTitles.size == positions.size) { "a title and a position for every place" }
    val matcher = SavedMatcher(typed)
    if (matcher.isEmpty || limit <= 0) return IntArray(0)
    // The nearest [limit] so far, sorted by distance: a short insertion list, no sort of every match.
    val best = IntArray(limit)
    val bestDistance = DoubleArray(limit)
    var count = 0
    for (i in foldedTitles.indices) {
        if (!matcher.matches(foldedTitles[i])) continue
        val d = distanceM(center, positions[i])
        if (count == limit && d >= bestDistance[limit - 1]) continue
        var at = if (count < limit) count++ else limit - 1
        while (at > 0 && bestDistance[at - 1] > d) {
            best[at] = best[at - 1]
            bestDistance[at] = bestDistance[at - 1]
            at--
        }
        best[at] = i
        bestDistance[at] = d
    }
    return best.copyOf(count)
}

/**
 * The camera that shows a chosen result (FIND-7) in a map view of [widthPt] × [heightPt]: centred on
 * the result. An entry whose extent does not fit at zoom 13 gets the largest zoom, fractional, at
 * which the whole extent fits the whole view with the entry at its centre, without padding
 * (findings c6), at least 5; any other entry gets the current zoom, kept within 13 to 17.
 */
fun resultCamera(p: Place, current: Camera, widthPt: Double, heightPt: Double): Camera {
    val center = LatLon(clampLatitude(p.position.lat), p.position.lon)
    val fit = p.extent?.let { fitZoom(center, it, widthPt, heightPt) } ?: Double.POSITIVE_INFINITY
    val zoom = if (fit >= RESULT_MIN_ZOOM) {
        current.zoom.coerceIn(RESULT_MIN_ZOOM, MAX_MAP_ZOOM)
    } else {
        max(MIN_MAP_ZOOM, fit)
    }
    return Camera(center, zoom)
}

/** The largest zoom at which [extent] (west, south, east, north) fits the view centred on [center]. */
private fun fitZoom(center: LatLon, extent: DoubleArray, widthPt: Double, heightPt: Double): Double {
    val west = extent[0]
    var east = extent[2]
    if (west > east) east += 360.0 // an extent across the 180° meridian
    var lon = center.lon
    if (lon < west && lon + 360.0 <= east) lon += 360.0
    val ptPerDegree = worldSizePt(0.0) / 360.0
    val halfX = max(0.0, max(lon - west, east - lon)) * ptPerDegree
    val y = toWorld(center, 0.0)[1]
    val north = toWorld(LatLon(extent[3], center.lon), 0.0)[1]
    val south = toWorld(LatLon(extent[1], center.lon), 0.0)[1]
    val halfY = max(0.0, max(y - north, south - y))
    return min(zoomFor(widthPt / 2.0, halfX), zoomFor(heightPt / 2.0, halfY))
}

/** The zoom at which [half] pt at zoom 0 grows to [room] pt. */
private fun zoomFor(room: Double, half: Double): Double = if (half <= 0.0) Double.POSITIVE_INFINITY else ln(room / half) / ln(2.0)
