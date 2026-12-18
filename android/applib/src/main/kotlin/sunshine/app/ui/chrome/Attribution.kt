package sunshine.app.ui.chrome

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.BasicText
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.SideEffect
import androidx.compose.runtime.Stable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.Saver
import androidx.compose.runtime.saveable.listSaver
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.runtime.snapshots.Snapshot
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.layout.Layout
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.getTextLayoutResult
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.text
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.TextLayoutResult
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.unit.Constraints
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.dp
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt
import sunshine.app.AppGraph
import sunshine.app.testhook.TestIds
import sunshine.app.ui.look.FloatingCard
import sunshine.app.ui.look.Palette
import sunshine.app.ui.look.TypeScale

/** The attribution lines of SRC-2, with the addresses of their links. */
object AttributionTexts {
    const val MAP = "Map data: © OpenStreetMap contributors, SRTM | Map style: © OpenTopoMap (CC-BY-SA)"
    const val ELEVATION = "Elevation: © Mapterhorn and its sources"

    val MAP_LINKS: List<LineLink> =
        listOf(
            LineLink("OpenStreetMap", "https://www.openstreetmap.org/copyright"),
            LineLink("OpenTopoMap", "https://opentopomap.org"),
            LineLink("CC-BY-SA", "https://creativecommons.org/licenses/by-sa/3.0/")
        )
    val ELEVATION_LINKS: List<LineLink> = listOf(LineLink("Mapterhorn", "https://mapterhorn.com/attribution/"))

    /** How long the card stays expanded after a launch (VIEW-13). */
    const val SHOWN_MS = 5_000L

    /** The attribution button's accessible name (VIEW-13, LOOK-5). */
    const val BUTTON_NAME = "Map information"
}

/** A link inside a line of text: the words [text] of the line, which open [address] outside the app. */
data class LineLink(val text: String, val address: String)

/**
 * The attribution card's state (VIEW-13, STATE-3): expanded at every launch, collapsed at the
 * first gesture or tap on the map, after 5 s on the app's clock, or at `Got it` (VIEW-12). A tap
 * on its button ([toggle]) closes the card where it is [shown] and else opens it ([raised]): a card
 * that the button opened stays open until the next tap, whatever the gestures and the time; it is
 * the top card even while the first-run hint shows, and does not hide for lack of room but
 * scrolls (VIEW-11). It survives a return to the map screen and the activity's recreation; a
 * launch starts it afresh.
 */
@Stable
class AttributionCardState(expanded: Boolean, untilMs: Long, raised: Boolean) {
    /** Whether the card is expanded. */
    var expanded: Boolean by mutableStateOf(expanded)
        private set

    /** When, on the app's clock, the card collapses by itself. */
    var untilMs: Long by mutableLongStateOf(untilMs)
        private set

    /** Whether the card's button opened it. */
    var raised: Boolean by mutableStateOf(raised)
        private set

    /**
     * Whether the card is on the screen now: the map screen's layout tells, at each measure (it is
     * not shown where the first-run hint stands in its place or where it hid for lack of room).
     */
    internal var shown: Boolean = false

    /** The map's count of gestures and taps (CameraState.gestures) when the card was last shown. */
    internal var gestureBase: Int = 0

    /**
     * Whether the card's 5 s start when it is shown: after a launch and [open], they count from
     * the end of the composition that shows the card, however long that took; a card restored
     * with the activity runs on to [untilMs]. Not saved.
     */
    internal var fromShowing: Boolean = false

    /** Opens the card until the next tap on its button (VIEW-13): no gesture and no time collapses it. */
    fun open() {
        raised = true
        expanded = true
    }

    /** A tap on the attribution button (VIEW-13): closes the card where it is shown, and else opens it. */
    fun toggle() {
        if (shown && expanded) collapse() else open()
    }

    /** Collapses the card. */
    fun collapse() {
        expanded = false
        raised = false
    }

    companion object {
        /** Keeps the state across a return to the map screen and a recreation of the activity. */
        val Saver: Saver<AttributionCardState, Any> =
            listSaver(
                save = { listOf(it.expanded, it.untilMs, it.raised) },
                restore = { AttributionCardState(it[0] as Boolean, it[1] as Long, it[2] as Boolean) }
            )
    }
}

/**
 * The attribution card's state of this launch (VIEW-13): expanded for 5 s on the app's clock,
 * collapsed by the first gesture or tap on the map (the map's count of them grows); a card that
 * the button opened is left as it is.
 */
@Composable
fun rememberAttributionCard(graph: AppGraph): AttributionCardState {
    val clock = graph.platform.clock
    val state = rememberSaveable(saver = AttributionCardState.Saver) {
        AttributionCardState(expanded = true, untilMs = clock.nowMs() + AttributionTexts.SHOWN_MS, raised = false)
            .also { it.fromShowing = true }
    }
    remember(state) {
        state.gestureBase = Snapshot.withoutReadObservation { graph.camera.gestures.value }
        state
    }
    if (state.expanded && !state.raised) {
        val gestures = graph.camera.gestures.value
        SideEffect { if (gestures > state.gestureBase) state.collapse() }
    }
    DisposableEffect(state, state.expanded, state.raised, state.untilMs) {
        val timer = if (state.expanded && !state.raised) {
            val delay = if (state.fromShowing) AttributionTexts.SHOWN_MS else max(0L, state.untilMs - clock.nowMs())
            state.fromShowing = false
            clock.schedule(delay, "attribution card") {
                state.collapse()
            }
        } else {
            null
        }
        onDispose { timer?.cancel() }
    }
    return state
}

/**
 * The attribution card (VIEW-13, SRC-2): the two attribution lines with their links and the
 * legend of `Shade` and `Unknown` (OVL-5) on a floating card; a tap on it or on a link does not
 * collapse it. Its content scrolls when the layout gives it less than its height (VIEW-11).
 */
@Composable
fun AttributionCard(graph: AppGraph, modifier: Modifier = Modifier) {
    FloatingCard(modifier.testTag(TestIds.ATTRIBUTION)) {
        Column(
            Modifier.heightIn(max = CardMaxHeight).verticalScroll(rememberScrollState()).padding(horizontal = 16.dp, vertical = 12.dp),
            verticalArrangement = Arrangement.spacedBy(4.dp)
        ) {
            AttributionMap(graph)
            AttributionElevation(graph)
            OverlayLegend(graph, Modifier.padding(top = 8.dp))
        }
    }
}

/** The attribution line of the map (SRC-2), in the attribution card or in the first-run hint. */
@Composable
fun AttributionMap(graph: AppGraph, modifier: Modifier = Modifier) {
    LinkedLine(AttributionTexts.MAP, AttributionTexts.MAP_LINKS, {
        graph.platform.device.open(it)
    }, modifier.testTag(TestIds.ATTRIBUTION_MAP))
}

/** The attribution line of the elevation data (SRC-2). */
@Composable
fun AttributionElevation(graph: AppGraph, modifier: Modifier = Modifier) {
    LinkedLine(
        AttributionTexts.ELEVATION,
        AttributionTexts.ELEVATION_LINKS,
        { graph.platform.device.open(it) },
        modifier.testTag(TestIds.ATTRIBUTION_ELEVATION)
    )
}

/** The text layout that a [LinkedLine]'s text reported last. */
private class LayoutHolder {
    var result: TextLayoutResult? = null
}

/**
 * The most a top card's content is tall before it scrolls, wherever it stands: the map screen's
 * layout gives it less; an unbounded parent (a scrolling column) gets a bounded scroller.
 */
internal val CardMaxHeight = 2000.dp

/** The least size of a link's touch target (LOOK-5: links at least 24 × 24 pt). */
private val LinkTouch = 24.dp

/**
 * A line of text, wrapping, with [links] in it (SRC-2): the line is one text, as drawn, that the
 * screen reader reads whole; each link is an element of its own over its words, underlined, named
 * by them and opening its address with [open] (outside the app). Each link's element covers at
 * least 24 × 24 pt. The links are Compose's link markers inside the line's text, so the tests
 * read the line's text as drawn and find a link by its words (STEPS 3.4).
 */
@Composable
fun LinkedLine(
    line: String,
    links: List<LineLink>,
    open: (String) -> Unit,
    modifier: Modifier = Modifier,
    style: TextStyle = TypeScale.bodySmall.copy(color = Palette.Ink)
) {
    val ranges = remember(line, links) { links.map { link -> line.indexOf(link.text).let { it until it + link.text.length } } }
    val text = remember(line, ranges) {
        buildAnnotatedString {
            append(line)
            for (r in ranges) {
                if (r.first >= 0) addStyle(SpanStyle(textDecoration = TextDecoration.Underline), r.first, r.last + 1)
            }
        }
    }
    val holder = remember { LayoutHolder() }
    Layout(
        content = {
            BasicText(text, Modifier.clearAndSetSemantics {}, style = style, onTextLayout = { holder.result = it })
            for (link in links) {
                Box(
                    Modifier
                        .semantics {
                            this.text = AnnotatedString(link.text)
                            this[SemanticsProperties.LinkTestMarker] = Unit
                        }.clickable { open(link.address) }
                )
            }
        },
        modifier =
            modifier.semantics {
                this.text = AnnotatedString(line)
                getTextLayoutResult { out ->
                    val result = holder.result ?: return@getTextLayoutResult false
                    out.add(result)
                    true
                }
            }
    ) { measurables, constraints ->
        val drawn = measurables[0].measure(constraints)
        val layout = holder.result?.takeIf { it.layoutInput.text == text && it.size.width == drawn.width }
        val least = LinkTouch.roundToPx()
        val boxes = measurables.drop(1).mapIndexed { i, m ->
            val range = ranges.getOrNull(i)
            val box = if (layout == null || range == null || range.first < 0) null else spanBox(layout, range)
            if (box == null) {
                m.measure(Constraints.fixed(0, 0)) to IntOffset.Zero
            } else {
                val w = max(least, box.width.roundToInt())
                val h = max(least, box.height.roundToInt())
                val x = (box.center.x - w / 2f).roundToInt()
                val y = (box.center.y - h / 2f).roundToInt()
                m.measure(Constraints.fixed(w, h)) to IntOffset(x, y)
            }
        }
        layout(drawn.width, drawn.height) {
            drawn.place(0, 0)
            for ((p, at) in boxes) p.place(at)
        }
    }
}

/** The box that the characters of [range] cover in [layout] (on one line or more). */
private fun spanBox(layout: TextLayoutResult, range: IntRange): Rect? {
    var box: Rect? = null
    val end = min(range.last, layout.layoutInput.text.length - 1)
    for (i in range.first..end) {
        val b = layout.getBoundingBox(i)
        box = box?.let { Rect(min(it.left, b.left), min(it.top, b.top), max(it.right, b.right), max(it.bottom, b.bottom)) } ?: b
    }
    return box
}
