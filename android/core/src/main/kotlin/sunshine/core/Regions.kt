package sunshine.core

// The pure parts of offline regions (REG-3, REG-4; design D4.4, D9 gap 5). Signatures by package
// 04; package 16 writes the bodies.

/** An area of the map in degrees. */
data class Bounds(val south: Double, val west: Double, val north: Double, val east: Double)

/** The area that a view shows. */
fun viewBounds(area: ViewArea): Bounds = TODO("package 16")

/** Whether a view crosses the 180° meridian (REG-3). */
fun crossesAntimeridian(area: ViewArea): Boolean = TODO("package 16")

/** The map tiles of a region: tile zooms 6 to 17 (REG-4). */
fun regionMapTiles(b: Bounds): Sequence<TileKey> = TODO("package 16")

/** The elevation tiles of a region, as design D9 gap 5 reads REG-4. */
fun regionElevationTiles(b: Bounds): Sequence<TileKey> = TODO("package 16")

/** The download button's information line (REG-3): `<w> × <h> km, <m> map tiles and <d> elevation tiles, about <t> min`. */
fun estimateLine(b: Bounds, mapTiles: Int, elevationTiles: Int): String = TODO("package 16")
