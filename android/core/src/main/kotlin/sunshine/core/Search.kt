package sunshine.core

// The pure parts of place search (FIND-2 to FIND-7, NETW-7, EARTH-6; design D4.4). Signatures by
// package 04; package 16 writes the bodies.

/** The text that the search sends and saves (FIND-2, NETW-7). */
fun normalizeQuery(text: String): String = TODO("package 16")

/** The search's bias: the map centre rounded to 0.1°, half up (NETW-7, PRIVACY-2). */
fun roundedBias(center: LatLon): LatLon = TODO("package 16")

/** The address of Photon's request for a text at a bias (NETW-7). */
fun photonUrl(query: String, bias: LatLon): String = TODO("package 16")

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

/** The places of Photon's features, as FIND-4 drops, titles, names the kind of and merges them. */
fun placesOf(features: List<Map<String, Any?>>, center: LatLon): List<Place> = TODO("package 16")

/** A place's second line (FIND-4). */
fun secondLine(p: Place): String = TODO("package 16")

/** A distance as the list shows it (FIND-4). */
fun distanceText(metres: Double): String = TODO("package 16")

/** A title without case and accents, for the matching of saved places (FIND-5). */
fun foldTitle(title: String): String = TODO("package 16")

/** Whether a saved place's folded title matches the typed text (FIND-5). */
fun matchesSaved(foldedTitle: String, typed: String): Boolean = TODO("package 16")

/** The camera that shows a chosen result (FIND-7) in a map view of that size. */
fun resultCamera(p: Place, current: Camera, widthPt: Double, heightPt: Double): Camera = TODO("package 16")
