package sunshine.app.ui.map

import android.graphics.Bitmap
import android.graphics.Paint
import android.graphics.Rect
import androidx.compose.foundation.Canvas
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.remember
import androidx.compose.runtime.snapshotFlow
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.drawIntoCanvas
import androidx.compose.ui.graphics.nativeCanvas
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.layout.positionInWindow
import kotlin.math.ceil
import kotlin.math.floor
import kotlin.math.pow
import kotlin.math.roundToInt
import kotlinx.coroutines.flow.distinctUntilChanged
import sunshine.app.AppGraph
import sunshine.app.data.MapTile
import sunshine.app.data.MapTiles
import sunshine.app.testhook.DrawnTile
import sunshine.app.ui.look.Palette
import sunshine.core.Camera
import sunshine.core.TILE_SIZE_PT
import sunshine.core.TileKey
import sunshine.core.ViewArea
import sunshine.core.tileZoom
import sunshine.core.toWorld

/**
 * OpenTopoMap's tiles (VIEW-6, SRC-1, EARTH-4), drawn on a Compose `Canvas` (design D1, D4.11):
 *
 * - Fog first; then, at the tile zoom that EARTH-4 gives for the camera's map zoom, each tile of
 *   256 px at its square of 512·2^z / 2^tz pt, edges on whole pixels so that neighbours meet
 *   without a seam.
 * - A tile that is still loading may have a stand-in from memory (VIEW-6): the nearest tile of a
 *   lower zoom, enlarged, and over it those of its four tiles of the next zoom that are held. A
 *   tile that failed or is not published stays Fog, also where a tile of a lower zoom is held (the
 *   website's decision 23).
 * - Only the tiles in view are needed from [MapTiles] (NETW-3), the nearest to the centre first;
 *   those that leave the view are no longer needed, so their waiting requests are dropped; none
 *   lies beyond the map's latitude limit (EARTH-2). `MapTiles` keeps the images of those in view
 *   and a bounded number of others (BUDGET-6); this layer keeps none of its own.
 * - Each frame is reported to the test hook, where there is one (STEPS.md 4.6 item 9): S, the
 *   camera, and each tile drawn, stand-ins included, with its key and its whole square on the
 *   screen in pt from the window's top left.
 */
@Composable
fun TileLayer(graph: AppGraph, modifier: Modifier = Modifier) {
    val camera = graph.camera
    val tiles = graph.mapTiles
    val platform = graph.platform
    val painter = remember { TilePainter() }

    // The tiles in view are needed (NETW-3); none once the map has left the screen.
    LaunchedEffect(tiles) {
        snapshotFlow { tilesInView(camera.area.value) }
            .distinctUntilChanged()
            .collect { tiles.need(it) }
    }
    DisposableEffect(tiles) { onDispose { tiles.need(emptyList()) } }

    Canvas(modifier.onGloballyPositioned { painter.originPx = it.positionInWindow() }) {
        // Read in the draw phase only: a move or a tile's change draws again, without recomposing.
        tiles.changes.value
        val view = camera.camera.value
        val hook = platform.hook
        val drawn = painter.draw(this, view, tiles::tile, report = hook != null)
        hook?.frame(platform.clock.nowMs(), view, drawn)
    }
}

/**
 * The keys of the map tiles that cover [area] at its tile zoom (EARTH-4), the nearest to the
 * centre first, each once; none beyond the map's latitude limit (EARTH-2). Empty for a view of no size.
 */
fun tilesInView(area: ViewArea): List<TileKey> {
    if (area.widthPt <= 0.0 || area.heightPt <= 0.0) return emptyList()
    val grid = Grid(Camera(area.center, area.zoom), area.widthPt, area.heightPt)
    val keys = ArrayList<Pair<TileKey, Double>>()
    val seen = HashSet<TileKey>()
    for (row in grid.rows) {
        for (column in grid.columns) {
            val key = grid.key(column, row)
            if (!seen.add(key)) continue
            val dx = (column + 0.5) * grid.tilePt - grid.centreX
            val dy = (row + 0.5) * grid.tilePt - grid.centreY
            keys += key to (dx * dx + dy * dy)
        }
    }
    return keys.sortedBy { it.second }.map { it.first }
}

/**
 * The squares of the map tiles over a view of [widthPt] × [heightPt] at [camera] (EARTH-4): world
 * pt at the camera's zoom, columns without bound (the world repeats east and west), rows within
 * the world.
 */
internal class Grid(camera: Camera, val widthPt: Double, val heightPt: Double) {
    val tileZoom: Int = tileZoom(camera.zoom)
    val count: Int = 1 shl tileZoom
    val tilePt: Double = TILE_SIZE_PT * 2.0.pow(camera.zoom) / count
    val centreX: Double
    val centreY: Double

    init {
        val w = toWorld(camera.center, camera.zoom)
        centreX = w[0]
        centreY = w[1]
    }

    /** The view's left and top edges in world pt. */
    val left: Double get() = centreX - widthPt / 2
    val top: Double get() = centreY - heightPt / 2

    val columns: IntRange get() = floor(left / tilePt).toInt()..(ceil((left + widthPt) / tilePt).toInt() - 1)
    val rows: IntRange get() = maxOf(0, floor(top / tilePt).toInt())..minOf(count - 1, ceil((top + heightPt) / tilePt).toInt() - 1)

    /** The key of the tile at [column] (any whole number: the world repeats) and [row]. */
    fun key(column: Int, row: Int): TileKey = TileKey(tileZoom, Math.floorMod(column, count), row)
}

/** Draws the tiles of one frame; holds what it reuses between frames (no images). */
internal class TilePainter {
    /** The layer's top left in the window, in px. */
    var originPx: Offset = Offset.Zero

    private val paint = Paint(Paint.FILTER_BITMAP_FLAG)
    private val src = Rect()
    private val dst = Rect()

    /**
     * Draws Fog and the tiles over the whole of [scope] at [camera], each as [tiles] has it now;
     * with [report], returns what it drew, stand-ins included, for the hook.
     */
    fun draw(scope: DrawScope, camera: Camera, tiles: (TileKey) -> MapTile, report: Boolean): List<DrawnTile> = with(scope) {
        drawRect(Palette.Fog)
        val d = density.toDouble()
        val grid = Grid(camera, size.width / d, size.height / d)
        val drawn = if (report) ArrayList<DrawnTile>() else null
        val stoodIn = if (report) HashSet<TileKey>() else null
        drawIntoCanvas { canvas ->
            val native = canvas.nativeCanvas
            for (row in grid.rows) {
                for (column in grid.columns) {
                    val leftPt = column * grid.tilePt - grid.left
                    val topPt = row * grid.tilePt - grid.top
                    val key = grid.key(column, row)
                    when (val tile = tiles(key)) {
                        is MapTile.Image -> {
                            place(leftPt, topPt, grid.tilePt, d)
                            native.drawBitmap(tile.bitmap, null, dst, paint)
                            drawn?.add(drawnTile(key, leftPt, topPt, grid.tilePt, d))
                        }

                        MapTile.Loading -> standIn(native, tiles, key, leftPt, topPt, grid.tilePt, d, drawn, stoodIn)

                        // Not published or failed: Fog (VIEW-6, the website's decision 23).
                        MapTile.NotPublished, MapTile.Failed -> Unit
                    }
                }
            }
        }
        drawn ?: emptyList()
    }

    /**
     * Stands in for the loading tile [key] at [leftPt], [topPt]: the nearest tile of a lower zoom
     * held in memory, its part enlarged, then those of the tiles of the next zoom that are held.
     */
    private fun standIn(
        canvas: android.graphics.Canvas,
        tiles: (TileKey) -> MapTile,
        key: TileKey,
        leftPt: Double,
        topPt: Double,
        tilePt: Double,
        d: Double,
        drawn: MutableList<DrawnTile>?,
        stoodIn: MutableSet<TileKey>?
    ) {
        for (up in 1..minOf(MAX_UP, key.z)) {
            val parent = TileKey(key.z - up, key.x shr up, key.y shr up)
            val image = (tiles(parent) as? MapTile.Image)?.bitmap ?: continue
            val part = image.width shr up
            val px = (key.x - (parent.x shl up)) * part
            val py = (key.y - (parent.y shl up)) * part
            src.set(px, py, px + part, py + part)
            place(leftPt, topPt, tilePt, d)
            canvas.drawBitmap(image, src, dst, paint)
            if (drawn != null && stoodIn!!.add(parent)) {
                val size = tilePt * (1 shl up)
                drawn +=
                    drawnTile(parent, leftPt - (key.x - (parent.x shl up)) * tilePt, topPt - (key.y - (parent.y shl up)) * tilePt, size, d)
            }
            break
        }
        if (key.z >= MAX_TILE_ZOOM) return
        val half = tilePt / 2
        for (dy in 0..1) {
            for (dx in 0..1) {
                val child = TileKey(key.z + 1, key.x * 2 + dx, key.y * 2 + dy)
                val image: Bitmap = (tiles(child) as? MapTile.Image)?.bitmap ?: continue
                place(leftPt + dx * half, topPt + dy * half, half, d)
                canvas.drawBitmap(image, null, dst, paint)
                if (drawn != null && stoodIn!!.add(child)) drawn += drawnTile(child, leftPt + dx * half, topPt + dy * half, half, d)
            }
        }
    }

    /** [dst] as the square at [leftPt], [topPt] of [sizePt], in px, its edges on whole pixels. */
    private fun place(leftPt: Double, topPt: Double, sizePt: Double, d: Double) {
        dst.set(
            (leftPt * d).roundToInt(),
            (topPt * d).roundToInt(),
            ((leftPt + sizePt) * d).roundToInt(),
            ((topPt + sizePt) * d).roundToInt()
        )
    }

    private fun drawnTile(key: TileKey, leftPt: Double, topPt: Double, sizePt: Double, d: Double): DrawnTile {
        val ox = originPx.x / d
        val oy = originPx.y / d
        return DrawnTile(key, ox + leftPt, oy + topPt, ox + leftPt + sizePt, oy + topPt + sizePt)
    }

    companion object {
        /** How many zooms below a loading tile a stand-in is looked for. */
        const val MAX_UP = 4

        /** The highest tile zoom (SRC-1, EARTH-4). */
        const val MAX_TILE_ZOOM = 17
    }
}
