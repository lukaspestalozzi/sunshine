package com.sunshine.app

/** A tile of a server. */
data class TileId(val z: Int, val x: Int, val y: Int)

/** Tiles of one zoom that lie side by side. The numbers include both ends (REG-4). */
data class TileRange(val z: Int, val west: Int, val north: Int, val east: Int, val south: Int) {
    val count
        get() = (east - west + 1) * (south - north + 1)

    /** From west to east, so that whoever goes through a large range can do it in steps. */
    val columns
        get() = (west..east).asSequence().map { copy(west = it, east = it) }

    operator fun contains(id: TileId) = id.z == z && id.x in west..east && id.y in north..south
}

/** The part of a region that comes from one server, in the order in which it is loaded. */
class RegionTiles(val id: Long, val ranges: List<TileRange>) {
    val count = ranges.sumOf { it.count }

    fun allColumns() = ranges.asSequence().flatMap { it.columns }.iterator()

    operator fun contains(tile: TileId) = ranges.any { tile in it }
}
