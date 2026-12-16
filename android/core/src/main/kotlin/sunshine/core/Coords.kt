package sunshine.core

// The coordinate formats (EARTH-5; design D4.1). Signatures by package 04; package 14 writes the
// bodies.

/** The setting `Coordinates` (CFG-1): `Decimal`, `Degrees, minutes, seconds`, `Swiss grid LV95`. */
enum class CoordFormat { DECIMAL, DMS, LV95 }

/** A position as the app shows it in a format (EARTH-5), e.g. `46.6863° N, 7.8632° E`. */
fun formatCoords(p: LatLon, format: CoordFormat): String = TODO("package 14")

/** A position read from typed coordinates (FIND-6), with the title that its search result shows. */
data class ParsedCoords(val position: LatLon, val title: String)
