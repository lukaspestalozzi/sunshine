package sunshine.app.ui.map

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.requiredSize
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.dp
import kotlin.math.min
import kotlin.math.roundToInt
import sunshine.app.AppGraph
import sunshine.app.platform.Position
import sunshine.app.testhook.SunshineValues
import sunshine.app.testhook.TestIds
import sunshine.app.testhook.positionAge
import sunshine.app.ui.look.Palette
import sunshine.core.Camera
import sunshine.core.LatLon
import sunshine.core.metresPerPt
import sunshine.core.toWorld
import sunshine.core.worldSizePt

/**
 * The position dot (POS-4): the user's latest position as a dot of Here while fresh and of Stale
 * while old (LOOK-1), with a Paper rim, and no direction: a heading is never shown. It is drawn at
 * the position wherever the camera is, centred there, its box the dot's (step 157 reads the box's
 * centre), exposing its age as `age` (STEPS 10.3). The map view places it above the overlay and
 * below the sun line and the crosshair (design D4.11), and only once there is a position: before
 * the first one the map shows no dot (composed without one, it stands at its box's centre, old).
 */
@Composable
fun PositionDot(graph: AppGraph, modifier: Modifier = Modifier) {
    val position = graph.location.position.value
    val fresh = position != null && graph.location.fresh.value
    val colour = dotColour(fresh)
    Canvas(
        modifier
            .atPosition(graph, position)
            .requiredSize(DOT_DP.dp)
            .testTag(TestIds.POSITION_DOT)
            .semantics {
                contentDescription = "Your position"
                positionAge = if (fresh) SunshineValues.FRESH else SunshineValues.OLD
            }
    ) {
        drawCircle(Palette.Paper)
        drawCircle(colour, radius = size.minDimension / 2 - RIM_DP.dp.toPx())
    }
}

/**
 * The dot's accuracy circle (POS-4): a translucent disc of the reported accuracy around the
 * position, as large on the ground as the accuracy (EARTH-4: by the map's scale at the position's
 * latitude), its box the circle's (step 158 reads its radius from the box). In the dot's colour.
 * Of no size, so not drawn, where the platform reported no accuracy (or there is no position).
 */
@Composable
fun PositionAccuracy(graph: AppGraph, modifier: Modifier = Modifier) {
    val position = graph.location.position.value
    val accuracy = position?.accuracyM
    val fresh = position != null && graph.location.fresh.value
    val colour = dotColour(fresh)
    val zoom = graph.camera.camera.value.zoom
    val density = LocalDensity.current.density
    val diameter = if (position == null || accuracy == null) 0.dp else accuracyDiameterDp(accuracy, position.lat, zoom, density)
    Canvas(
        modifier
            .atPosition(graph, position)
            .requiredSize(diameter)
            .testTag(TestIds.POSITION_ACCURACY)
            .semantics { contentDescription = "Position accuracy" }
    ) {
        drawCircle(colour.copy(alpha = FILL_ALPHA))
        val edge = EDGE_DP.dp.toPx()
        if (size.minDimension > 2 * edge) {
            drawCircle(colour.copy(alpha = EDGE_ALPHA), radius = size.minDimension / 2 - edge / 2, style = Stroke(edge))
        }
    }
}

/**
 * The diameter of the accuracy circle of [accuracyM] at latitude [lat] and map zoom [zoom], in dp
 * (a pt of the map is a dp), at most [MAX_CIRCLE_PX] px at [density] px a dp, which a layout holds.
 */
internal fun accuracyDiameterDp(accuracyM: Double, lat: Double, zoom: Double, density: Float): Dp {
    val pt = 2 * accuracyM / metresPerPt(lat, zoom)
    return min(pt, MAX_CIRCLE_PX / density.toDouble()).toFloat().dp
}

/**
 * Where [position] lies on the screen relative to the map's centre, in pt (dp): right and down
 * positive, the shorter way round the world in longitude.
 */
internal fun offsetPt(camera: Camera, position: Position): Pair<Double, Double> {
    val centre = toWorld(camera.center, camera.zoom)
    val at = toWorld(LatLon(position.lat, position.lon), camera.zoom)
    val world = worldSizePt(camera.zoom)
    var dx = at[0] - centre[0]
    if (dx > world / 2) dx -= world
    if (dx < -world / 2) dx += world
    return dx to at[1] - centre[1]
}

/** Moves an element centred on the map's centre to [position] (none: it stays), following the camera at every frame. */
private fun Modifier.atPosition(graph: AppGraph, position: Position?): Modifier = offset {
    if (position == null) return@offset IntOffset.Zero
    val (dx, dy) = offsetPt(graph.camera.camera.value, position)
    IntOffset((dx * density).roundToInt(), (dy * density).roundToInt())
}

/** The dot's size and its Paper rim, in dp. */
private const val DOT_DP = 16
private const val RIM_DP = 2

/** The accuracy circle: its fill and its edge's alpha, and the edge's width in dp. */
private const val FILL_ALPHA = 0.15f
private const val EDGE_ALPHA = 0.5f
private const val EDGE_DP = 1

/** The largest accuracy circle that is drawn to its size, in px: beyond it the screen lies inside it anyway. */
private const val MAX_CIRCLE_PX = 30_000.0

/** The colour of a dot of that age (LOOK-1). */
internal fun dotColour(fresh: Boolean): Color = if (fresh) Palette.Here else Palette.Stale
