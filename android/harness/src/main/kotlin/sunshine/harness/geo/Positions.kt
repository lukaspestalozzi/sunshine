package sunshine.harness.geo

/** A position in degrees (WGS 84), as the steps write it (STEPS.md 3.2, 3.7). */
data class Position(val lat: Double, val lon: Double, val name: String? = null) {
    /** As STEPS.md writes a position: `46.6863° N, 7.8632° E`, or its name. */
    override fun toString(): String =
        name ?: "${kotlin.math.abs(lat)}° ${if (lat < 0) "S" else "N"}, ${kotlin.math.abs(lon)}° ${if (lon < 0) "W" else "E"}"
}

/** A tile key `z/x/y` of SRC-1 (the harness's own type, not the app's). */
data class TileKeyH(val z: Int, val x: Int, val y: Int) {
    override fun toString() = "$z/$x/$y"
}

/**
 * The named positions of `openspec/STEPS.md` 3.7, exactly as the table gives them. A unit test
 * compares them with the vocabulary's table.
 */
object NamedPositions {
    val all: List<Position> =
        listOf(
            Position(46.8182, 8.2275, "the Alps overview"),
            Position(46.6863, 7.8632, "Interlaken"),
            Position(46.5935, 7.9091, "Lauterbrunnen"),
            Position(46.6242, 8.0414, "Grindelwald"),
            Position(46.5590, 7.8920, "Mürren"),
            Position(46.5853, 7.9610, "Kleine Scheidegg"),
            Position(46.0519, 8.1939, "Viganella church"),
            Position(46.7694, 8.6918, "Bristen"),
            Position(46.3507, 9.6216, "Vicosoprano"),
            Position(47.4399, 11.8941, "Rattenberg"),
            Position(59.8787, 8.5942, "Rjukan"),
            Position(46.57763, 8.00547, "Eiger")
        )

    val byName: Map<String, Position> = all.associateBy { it.name!! }
}
