package sunshine.core

// The sun (SKY-1 to SKY-4; design D4.1). Signatures by package 04; package 14 writes the bodies.

/** The sun's geometric position at an instant, seen from a position (SKY-1). */
fun sunPosition(instantMs: Long, p: LatLon): SunPosition = TODO("package 14")

/** The apparent elevation of the sun's centre for a geometric elevation, with refraction (SKY-2). */
fun apparentElevation(geometricDeg: Double): Double = TODO("package 14")

/** The apparent elevation of the sun's upper edge: the apparent centre + 0.266° (SKY-2). */
fun upperEdge(geometricDeg: Double): Double = TODO("package 14")

/**
 * The astronomical events of a day at a position (SKY-3): each instant in ms, null where it does not
 * occur that day; the day length in ms.
 */
data class SunEvents(val civilDawnMs: Long?, val sunriseMs: Long?, val sunsetMs: Long?, val civilDuskMs: Long?, val dayLengthMs: Long)

/** The sun's events of a day at a position (SKY-3). */
fun sunEvents(day: Day, p: LatLon): SunEvents = TODO("package 14")
