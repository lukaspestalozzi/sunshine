package sunshine.app.ui.chrome

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.SideEffect
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.Saver
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.layout.IntrinsicMeasurable
import androidx.compose.ui.layout.IntrinsicMeasureScope
import androidx.compose.ui.layout.Layout
import androidx.compose.ui.layout.Measurable
import androidx.compose.ui.layout.MeasurePolicy
import androidx.compose.ui.layout.MeasureResult
import androidx.compose.ui.layout.MeasureScope
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.unit.Constraints
import androidx.compose.ui.unit.dp
import java.math.BigDecimal
import java.math.RoundingMode
import kotlin.math.max
import sunshine.app.AppGraph
import sunshine.app.data.DebugSwitches
import sunshine.app.data.MemoryUse
import sunshine.app.data.Resolution
import sunshine.app.data.TileSource
import sunshine.app.engine.AgreementResult
import sunshine.app.engine.Duration
import sunshine.app.engine.OverlayDayState
import sunshine.app.engine.millisText
import sunshine.app.testhook.TestIds
import sunshine.app.ui.look.Elevation
import sunshine.app.ui.look.Palette
import sunshine.app.ui.look.SunshineShapes
import sunshine.app.ui.look.TypeScale
import sunshine.core.LatLon
import sunshine.core.ViewArea

/**
 * The debug box (CFG-4): while a debug switch is on, the lines of each group whose switch is on,
 * in CFG-4's groups and order, each the latest value since the launch (the website's decision 15):
 *
 * | Group | Lines |
 * | --- | --- |
 * | `Timings` | `Horizon`, `Sun periods`, `Overlay`, `Whole day`: whole ms, tenths below 10 ms; the horizon, the overlay and the whole day with the part spent on tiles |
 * | `Tiles` | `Overlay tiles`, `Horizon tiles`: `network <n>, storage <n>, memory <n>, unavailable <n>`; `Memory`: `<x.x> MiB in <n> elevation tiles` |
 * | `Day state` | `Steps ready` (`<n> of <n>`), `Cell and step`, `Area and zoom`, `Reused cells` (%), `Kept days` |
 * | `Agreement check` | `Agreement`: the share of the checked cells that agree, and their number |
 *
 * A line without a value yet shows [NO_VALUE]. The numbers come from the engine: [AppGraph.stats]
 * (durations and tiles by source), `ElevationStore.memory()` (the decoded elevation tiles held in
 * memory, read again whenever a horizon, an overlay or a step of the day ends), the overlay's day
 * state (kept here while no day is shown, so that it stays the latest since the launch) and the
 * agreement check's result. The box only reads them: it never changes what the app computes or
 * requests, and holds no timer of its own.
 *
 * It never scrolls and never covers the crosshair: the layout gives it at most the height that
 * VIEW-11's giving way leaves it, and the lines that do not fit give way, those without a value
 * first, then the last ones with a value ([shownLines]); the lines shown keep CFG-4's order. A
 * line that gave way has no size and is not drawn, and stays, hidden, in the box's tree as the
 * website's hidden overflow does (STEPS.md 132), so that step 225 reads the whole `Tiles` group.
 * It answers its natural height as its maximum intrinsic height. Every text is in the Mono cut
 * (LOOK-2), which has no `′` or `″`: no line uses them.
 */
@Composable
fun DebugBox(graph: AppGraph, modifier: Modifier = Modifier) {
    val switches = graph.settings.values.value.debug
    val day = latestDayState(graph)
    val stats = graph.stats
    val values =
        DebugValues(
            horizon = if (switches.timings) stats.horizon.value else null,
            periods = if (switches.timings) stats.periods.value else null,
            overlay = if (switches.timings) stats.overlay.value else null,
            wholeDay = if (switches.timings) stats.wholeDay.value else null,
            overlayTiles = if (switches.tiles) stats.overlayTiles.value else null,
            horizonTiles = if (switches.tiles) stats.horizonTiles.value else null,
            memory = if (switches.tiles) memoryNow(graph) else null,
            day = if (switches.dayState) day else null,
            agreement = if (switches.agreement) graph.agreement.result.value else null
        )
    DebugLines(debugLines(switches, values), modifier)
}

/**
 * The decoded elevation tiles in memory now. The store's count is no state of Compose: reading the
 * durations of the works that load tiles makes the box read it again each time one of them ends.
 */
@Composable
private fun memoryNow(graph: AppGraph): MemoryUse {
    graph.stats.horizon.value
    graph.stats.overlay.value
    graph.stats.wholeDay.value
    graph.overlay.dayState.value
    return graph.elevation.memory()
}

/**
 * The overlay's day state, or while no day is shown (`Off`, below zoom 11) the latest the box has
 * seen since the launch (CFG-4), kept across pages and rotations with the map screen's saved state.
 */
@Composable
private fun latestDayState(graph: AppGraph): OverlayDayState? = latest(graph.overlay.dayState.value)

/** [now], or while it is null the last value that it had in this composition, kept with the saved state. */
@Composable
internal fun latest(now: OverlayDayState?): OverlayDayState? {
    val kept = rememberSaveable(saver = LatestDay.SAVER) { LatestDay() }
    // An equal value changes nothing (structural equality), so the box is drawn again only for a new one.
    SideEffect { if (now != null) kept.day.value = now }
    return now ?: kept.day.value
}

/** The latest day state that the box has seen. */
private class LatestDay(initial: OverlayDayState? = null) {
    val day = mutableStateOf(initial)

    companion object {
        val SAVER: Saver<LatestDay, DoubleArray> =
            Saver(save = { it.day.value?.let(::encodeDayState) ?: DoubleArray(0) }, restore = { LatestDay(decodeDayState(it)) })
    }
}

/** [state] as numbers for the saved state; [decodeDayState] reads them back. */
internal fun encodeDayState(state: OverlayDayState): DoubleArray = doubleArrayOf(
    state.ready.toDouble(),
    state.steps.toDouble(),
    state.resolution.cellPt.toDouble(),
    state.resolution.stepMinutes.toDouble(),
    state.area.center.lat,
    state.area.center.lon,
    state.area.zoom,
    state.area.widthPt,
    state.area.heightPt,
    state.reusedPercent ?: Double.NaN,
    state.keptDays.toDouble()
)

/** The day state of [encodeDayState]; null for anything else. */
internal fun decodeDayState(n: DoubleArray): OverlayDayState? {
    if (n.size != DAY_STATE_NUMBERS) return null
    return OverlayDayState(
        ready = n[0].toInt(),
        steps = n[1].toInt(),
        resolution = Resolution(n[2].toInt(), n[3].toInt()),
        area = ViewArea(LatLon(n[4], n[5]), n[6], n[7], n[8]),
        reusedPercent = n[9].takeUnless { it.isNaN() },
        keptDays = n[10].toInt()
    )
}

private const val DAY_STATE_NUMBERS = 11

/**
 * The lines laid out by [GiveWay] on the box's card, in the Mono cut (LOOK-2). A line that gives
 * way has no size and lies below the box's content, clipped: nothing of it is drawn, as the
 * website's box hides what does not fit, and its text stays in the box's tree of elements, hidden
 * (STEPS.md 132 names such lines; step 225 reads the whole `Tiles` group).
 */
@Composable
internal fun DebugLines(lines: List<DebugLine>, modifier: Modifier = Modifier) {
    val valued = lines.map { it.value != null }
    Layout(
        content = {
            for (line in lines) Text(line.text, color = Palette.Ink, style = TypeScale.mono)
        },
        modifier =
            modifier
                .fillMaxWidth()
                .shadow(Elevation.FLOATING, SunshineShapes.medium)
                .clip(SunshineShapes.medium)
                .background(Palette.Paper)
                .testTag(TestIds.DEBUG_BOX)
                .padding(horizontal = 12.dp, vertical = 8.dp)
                .clipToBounds(),
        measurePolicy = remember(valued) { GiveWay(valued) }
    )
}

/**
 * Lays the lines out one under the other, as many as the height allows ([shownLines], by each
 * line's height at the box's width), in their order. A line that gives way is measured with no
 * height and placed below the content's bottom edge, one under the other by the height it would
 * have, so that its text keeps its own row. The box never scrolls. Its natural height (the maximum
 * intrinsic height that the layout reads) is that of all its lines.
 */
internal class GiveWay(private val valued: List<Boolean>) : MeasurePolicy {
    override fun MeasureScope.measure(measurables: List<Measurable>, constraints: Constraints): MeasureResult {
        val heights = measurables.map { it.maxIntrinsicHeight(constraints.maxWidth) }
        val room = if (constraints.hasBoundedHeight) constraints.maxHeight else Int.MAX_VALUE
        val shown = shownLines(heights, valued, room).toSet()
        val placeables = measurables.mapIndexed { i, m ->
            m.measure(
                if (i in
                    shown
                ) {
                    Constraints(maxWidth = constraints.maxWidth)
                } else {
                    Constraints(maxWidth = constraints.maxWidth, maxHeight = 0)
                }
            )
        }
        val widest = shown.maxOfOrNull { placeables[it].width } ?: 0
        val width = max(constraints.minWidth, widest).coerceAtMost(constraints.maxWidth)
        val height = shown.sumOf { placeables[it].height }.coerceIn(constraints.minHeight, constraints.maxHeight)
        return layout(width, height) {
            // Placed in CFG-4's order, so that the order of the box's elements is that of its lines.
            var y = 0
            var below = height
            for (i in placeables.indices) {
                if (i in shown) {
                    placeables[i].place(0, y)
                    y += placeables[i].height
                } else {
                    placeables[i].place(0, below)
                    below += heights[i]
                }
            }
        }
    }

    override fun IntrinsicMeasureScope.maxIntrinsicHeight(measurables: List<IntrinsicMeasurable>, width: Int): Int =
        measurables.sumOf { it.maxIntrinsicHeight(width) }

    override fun IntrinsicMeasureScope.minIntrinsicHeight(measurables: List<IntrinsicMeasurable>, width: Int): Int =
        measurables.sumOf { it.minIntrinsicHeight(width) }

    override fun IntrinsicMeasureScope.maxIntrinsicWidth(measurables: List<IntrinsicMeasurable>, height: Int): Int =
        measurables.maxOfOrNull { it.maxIntrinsicWidth(Constraints.Infinity) } ?: 0

    override fun IntrinsicMeasureScope.minIntrinsicWidth(measurables: List<IntrinsicMeasurable>, height: Int): Int =
        measurables.maxOfOrNull { it.minIntrinsicWidth(Constraints.Infinity) } ?: 0
}

/**
 * The lines that fit into [room] px, by their [heights], in their order (the website's decision 15):
 * all where all fit. Else the lines with a value ([valued]) are kept first, then those without, each
 * in CFG-4's order where it still fits: the lines without a value give way first, then the last
 * lines with one; a line too tall for what is left gives way to a later one that fits.
 */
internal fun shownLines(heights: List<Int>, valued: List<Boolean>, room: Int): List<Int> {
    if (heights.sum() <= room) return heights.indices.toList()
    val byValue = heights.indices.partition { valued.getOrElse(it) { false } }
    var left = room
    val kept = ArrayList<Int>()
    for (i in byValue.first + byValue.second) {
        if (heights[i] > left) continue
        kept += i
        left -= heights[i]
    }
    return kept.sorted()
}

/** One line of the debug box: its label and its value, null before the first. */
data class DebugLine(val label: String, val value: String?) {
    /** The line as the box shows it: `<label>: <value>`. */
    val text: String get() = "$label: ${value ?: NO_VALUE}"
}

/** What the debug box shows; null where there is no value yet or the group's switch is off. */
data class DebugValues(
    val horizon: Duration? = null,
    val periods: Duration? = null,
    val overlay: Duration? = null,
    val wholeDay: Duration? = null,
    val overlayTiles: Map<TileSource, Int>? = null,
    val horizonTiles: Map<TileSource, Int>? = null,
    val memory: MemoryUse? = null,
    val day: OverlayDayState? = null,
    val agreement: AgreementResult? = null
)

/** The value of a line that has none yet. */
const val NO_VALUE = "–"

/** The labels of the lines, in CFG-4's groups and order (the website's decision 15). */
object DebugLabels {
    const val HORIZON = "Horizon"
    const val PERIODS = "Sun periods"
    const val OVERLAY = "Overlay"
    const val WHOLE_DAY = "Whole day"
    const val OVERLAY_TILES = "Overlay tiles"
    const val HORIZON_TILES = "Horizon tiles"
    const val MEMORY = "Memory"
    const val STEPS_READY = "Steps ready"
    const val CELL_AND_STEP = "Cell and step"
    const val AREA_AND_ZOOM = "Area and zoom"
    const val REUSED_CELLS = "Reused cells"
    const val KEPT_DAYS = "Kept days"
    const val AGREEMENT = "Agreement"
}

/** The lines of the groups whose switch is on, in CFG-4's order: `Timings`, `Tiles`, `Day state`, `Agreement check`. */
fun debugLines(switches: DebugSwitches, values: DebugValues): List<DebugLine> {
    val out = ArrayList<DebugLine>()
    if (switches.timings) {
        out += DebugLine(DebugLabels.HORIZON, values.horizon?.let { durationText(it, withTiles = true) })
        out += DebugLine(DebugLabels.PERIODS, values.periods?.let { durationText(it, withTiles = false) })
        out += DebugLine(DebugLabels.OVERLAY, values.overlay?.let { durationText(it, withTiles = true) })
        out += DebugLine(DebugLabels.WHOLE_DAY, values.wholeDay?.let { durationText(it, withTiles = true) })
    }
    if (switches.tiles) {
        out += DebugLine(DebugLabels.OVERLAY_TILES, values.overlayTiles?.let(::tilesText))
        out += DebugLine(DebugLabels.HORIZON_TILES, values.horizonTiles?.let(::tilesText))
        out += DebugLine(DebugLabels.MEMORY, values.memory?.let(::memoryText))
    }
    if (switches.dayState) {
        val day = values.day
        out += DebugLine(DebugLabels.STEPS_READY, day?.let { "${it.ready} of ${it.steps}" })
        out += DebugLine(DebugLabels.CELL_AND_STEP, day?.let { "${it.resolution.cellPt} pt, ${it.resolution.stepMinutes} min" })
        out += DebugLine(DebugLabels.AREA_AND_ZOOM, day?.let { areaText(it.area) })
        out += DebugLine(DebugLabels.REUSED_CELLS, day?.reusedPercent?.let { "${percentText(it)} %" })
        out += DebugLine(DebugLabels.KEPT_DAYS, day?.let { "${it.keptDays}" })
    }
    if (switches.agreement) {
        out += DebugLine(DebugLabels.AGREEMENT, values.agreement?.let(::agreementText))
    }
    return out
}

/** `152 ms`, `3.2 ms`; with the part spent on tiles `152 ms (tiles 40 ms)` ([millisText]: whole ms, tenths below 10 ms). */
fun durationText(d: Duration, withTiles: Boolean): String {
    val total = "${millisText(d.totalNanos)} ms"
    return if (withTiles) "$total (tiles ${millisText(d.tilesNanos)} ms)" else total
}

/** `network <n>, storage <n>, memory <n>, unavailable <n>`; a source not given counts 0 (step 225). */
fun tilesText(tiles: Map<TileSource, Int>): String = TileSource.entries.joinToString(", ") { "${it.name.lowercase()} ${tiles[it] ?: 0}" }

/** `<x.x> MiB in <n> elevation tiles` (one decimal, half up; `1 elevation tile`). */
fun memoryText(memory: MemoryUse): String {
    val mib = BigDecimal.valueOf(memory.bytes).divide(BigDecimal.valueOf(MIB), 1, RoundingMode.HALF_UP).toPlainString()
    return "$mib MiB in ${memory.tiles} elevation ${if (memory.tiles == 1) "tile" else "tiles"}"
}

/** `<width> × <height> pt, zoom <z>`: the resting area's size in whole pt, and its zoom with at most two decimals. */
fun areaText(area: ViewArea): String {
    val w = BigDecimal.valueOf(area.widthPt).setScale(0, RoundingMode.HALF_UP).toPlainString()
    val h = BigDecimal.valueOf(area.heightPt).setScale(0, RoundingMode.HALF_UP).toPlainString()
    val zoom = BigDecimal.valueOf(area.zoom).setScale(2, RoundingMode.HALF_UP).stripTrailingZeros()
    return "$w × $h pt, zoom ${if (zoom.scale() < 0) zoom.setScale(0).toPlainString() else zoom.toPlainString()}"
}

/** `<share> % of <n> cells`, or that no cell could be checked (a step at night has no sun to check against). */
fun agreementText(result: AgreementResult): String =
    if (result.cells == 0) "no cells to check" else "${percentText(result.percent)} % of ${result.cells} cells"

/** A share in % with one decimal, rounded down, so that `100.0` means all. */
fun percentText(percent: Double): String = BigDecimal.valueOf(percent).setScale(1, RoundingMode.DOWN).toPlainString()

private const val MIB = 1024L * 1024L
