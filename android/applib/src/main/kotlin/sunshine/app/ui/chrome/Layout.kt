package sunshine.app.ui.chrome

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.consumeWindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.Layout
import androidx.compose.ui.layout.Measurable
import androidx.compose.ui.layout.MeasureResult
import androidx.compose.ui.layout.MeasureScope
import androidx.compose.ui.layout.MultiContentMeasurePolicy
import androidx.compose.ui.layout.Placeable
import androidx.compose.ui.unit.Constraints
import androidx.compose.ui.unit.IntRect
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt
import sunshine.app.AppGraph
import sunshine.app.ui.map.ChromeBoxes
import sunshine.app.ui.map.LocalChromeBoxes
import sunshine.app.ui.panel.Panel

/**
 * The floating elements of the map screen (VIEW-10, VIEW-11), each in its slot, laid out by
 * [ChromePolicy] inside the safe area (the system bars, the cutout and the keyboard, as
 * [insets] give them; the app draws edge to edge, design D8): the search pill with the Settings
 * button, the overlay toggle and below it, while `Sun & shade` is selected and the overlay has a
 * notice, its status card; the offline notice (STATE-2); the top card, which is the attribution
 * card that its button opened, else the first-run hint (VIEW-12), else the attribution card while
 * it is expanded (VIEW-13); the debug box while a debug switch is on (CFG-4); the information
 * panel; the location button and the attribution button, always shown, above it, with the short
 * notices of the location button beside them (VIEW-10).
 *
 * What the slots ask of the packages that draw their contents:
 * - The panel (package 23) is given its width and a height. In the compact layout it is docked to
 *   the bottom edge: its height reaches the window's bottom edge, the band under the safe area
 *   included, so its content must stand at its top and must not pad itself by the insets (they
 *   are consumed here). Its natural height is read as its maximum intrinsic height, so it must
 *   answer one (no `SubcomposeLayout`, such as `BoxWithConstraints` or a lazy list, in it);
 *   where it cannot, it is given all the room below the crosshair. In the wide layout it is a
 *   card in the right column, at most as tall as the column allows.
 * - The status card (package 27) and the debug box (package 29) are given at most the height
 *   that VIEW-11's giving way leaves them: the status card scrolls its own content when that is
 *   less than its natural height; the debug box drops lines (the website's decision 15).
 * - The short notices of the location button (package 28) go into the slot [Slot.NOTICES].
 * Each slot takes the touches that fall on it, so that a touch on a floating element never
 * reaches the map below (VIEW-10: no control blocks the map, and the map takes no tap through a
 * card); the empty map between them takes every touch.
 */
@Composable
fun MapChrome(graph: AppGraph, modifier: Modifier = Modifier, insets: WindowInsets = WindowInsets.safeDrawing) {
    val settings = graph.settings.values.value
    val overlayOn = graph.overlay.enabled.value
    val statusShown = overlayOn && graph.overlay.notice.value != null
    val attribution = rememberAttributionCard(graph)
    val top = topCardOf(settings.hintDismissed, overlayOn, attribution.expanded, attribution.raised)
    val boxes = LocalChromeBoxes.current
    val policy = remember(insets, top, attribution.raised, boxes) {
        ChromePolicy(insets, top != TopCard.NONE, attribution.raised, boxes) { shown ->
            attribution.shown =
                shown && top == TopCard.ATTRIBUTION
        }
    }
    Layout(
        contents =
            listOf(
                { Slot { SearchPill(graph) } },
                { Slot { SettingsButton(graph) } },
                { Slot { OverlayToggle(graph) } },
                { if (statusShown) Slot { StatusCard(graph) } },
                { if (!graph.connectivity.online.value) Slot { OfflineNotice(graph) } },
                {
                    when (top) {
                        TopCard.HINT -> Slot { FirstRunHint(graph, onDismiss = { attribution.collapse() }) }
                        TopCard.ATTRIBUTION -> Slot { AttributionCard(graph) }
                        TopCard.NONE -> {}
                    }
                },
                { if (settings.debug.any) Slot { DebugBox(graph) } },
                { Slot { Panel(graph) } },
                { Slot { LocationButton(graph) } },
                {
                    Slot { AttributionButton(graph, onToggle = { attribution.toggle() }) }
                },
                // The short notices of the location button (POS-2, POS-3).
                { if (graph.location.notice.value != null) Slot { LocationNotice(graph) } }
            ),
        modifier = modifier.fillMaxSize().consumeWindowInsets(insets),
        measurePolicy = policy
    )
}

/** A floating element's slot: its content at the size the layout gives it, taking the touches that fall on it. */
@Composable
private fun Slot(content: @Composable () -> Unit) {
    Box(TakesTouches, propagateMinConstraints = true) { content() }
}

/**
 * Takes part in every touch that falls on the element, without consuming it: the element's own
 * controls still get it, but the map below does not (Compose gives a touch to the topmost element
 * that has pointer input). Invisible to the screen reader and to the tests' list of controls.
 */
private val TakesTouches: Modifier = Modifier.pointerInput(Unit) {
    awaitPointerEventScope {
        while (true) awaitPointerEvent()
    }
}

/** What the top card shows (VIEW-10). */
enum class TopCard { HINT, ATTRIBUTION, NONE }

/**
 * The top card (VIEW-10, VIEW-12, VIEW-13): the attribution card when its button opened it
 * ([raised]); else the first-run hint until `Got it`, except while `Sun & shade` is selected;
 * else the attribution card while it is [expanded]; else none.
 */
fun topCardOf(hintDismissed: Boolean, overlayOn: Boolean, expanded: Boolean, raised: Boolean): TopCard = when {
    raised && expanded -> TopCard.ATTRIBUTION
    !hintDismissed && !overlayOn -> TopCard.HINT
    expanded -> TopCard.ATTRIBUTION
    else -> TopCard.NONE
}

/** The two layouts of the map screen (VIEW-11, the website's decision 2). */
enum class ChromeKind { COMPACT, WIDE }

/** The slots of [MapChrome], in the order of its contents. */
internal object Slot {
    const val PILL = 0
    const val SETTINGS = 1
    const val TOGGLE = 2
    const val STATUS = 3
    const val OFFLINE = 4
    const val TOP = 5
    const val DEBUG = 6
    const val PANEL = 7
    const val LOCATION = 8
    const val ATTRIBUTION_BUTTON = 9
    const val NOTICES = 10
}

/** The website's decision 2 and VIEW-11, in pt. */
internal object ChromeMetrics {
    /** A window narrower than this and taller than wide has the compact layout. */
    const val COMPACT_WIDTH_PT = 600f

    /** A window lower than this is very low: the fixed elements may come close to the crosshair. */
    const val VERY_LOW_PT = 400f

    /** The margin to the safe area's edges and between floating elements. */
    const val MARGIN_PT = 8f

    /** The widest a column of the wide layout is. */
    const val COLUMN_PT = 344f

    /** The crosshair's box (the map package's crosshair is 24 dp, centred on the map). */
    const val CROSSHAIR_PT = 24f

    /** The clear box is the crosshair's box and this much on each side. */
    const val CLEAR_PT = 24f

    /** The least height of a card that scrolls before it hides (VIEW-11). */
    const val CARD_MIN_PT = 72f

    /** The least height of the debug box: one line with its padding. */
    const val DEBUG_MIN_PT = 36f
}

/**
 * The geometry of a window of [width] × [height] px whose safe area is [safe], at [pt] px a pt
 * (VIEW-10, VIEW-11, the website's decision 2). The crosshair's box is the map's centre.
 */
internal class ChromeFrame(val width: Int, val height: Int, val safe: IntRect, val pt: Float) {
    fun px(value: Float): Int = (value * pt).roundToInt()

    val margin: Int = px(ChromeMetrics.MARGIN_PT)

    /** Compact when narrower than 600 pt and taller than wide; else wide. */
    val kind: ChromeKind = if (width < px(ChromeMetrics.COMPACT_WIDTH_PT) && height > width) ChromeKind.COMPACT else ChromeKind.WIDE

    /** Lower than 400 pt. */
    val veryLow: Boolean = height < px(ChromeMetrics.VERY_LOW_PT)

    /** The crosshair's box, centred as the map centres it. */
    val crosshair: IntRect = run {
        val size = px(ChromeMetrics.CROSSHAIR_PT)
        val left = ((width - size) / 2f).roundToInt()
        val top = ((height - size) / 2f).roundToInt()
        IntRect(left, top, left + size, top + size)
    }

    /** The area kept clear: the crosshair's box and 24 pt around it. */
    val clear: IntRect = crosshair.inflate(px(ChromeMetrics.CLEAR_PT))

    private val column = px(ChromeMetrics.COLUMN_PT)

    /**
     * The controls' column: compact, across the safe area above the clear box; wide, on the left,
     * at most 344 pt wide and the margin away from the clear box.
     */
    val controls: IntRect =
        if (kind == ChromeKind.COMPACT) {
            IntRect(safe.left + margin, safe.top + margin, safe.right - margin, clear.top - margin)
        } else {
            IntRect(safe.left + margin, safe.top + margin, min(safe.left + margin + column, clear.left - margin), safe.bottom - margin)
        }

    /**
     * How far right the fixed elements (the search pill's row, the toggle, the offline notice)
     * reach: the column's edge, or in a very low wide window up to the margin from the crosshair's
     * own box (VIEW-11: only there may they come close to the crosshair).
     */
    val fixedRight: Int =
        if (kind == ChromeKind.WIDE && veryLow) {
            max(controls.right, min(safe.left + margin + column, crosshair.left - margin))
        } else {
            controls.right
        }

    /**
     * Where the panel and the buttons above it stand: compact, across the safe area (the panel
     * itself spans it and reaches the window's bottom edge); wide, the right column.
     */
    val panelArea: IntRect =
        if (kind == ChromeKind.COMPACT) {
            IntRect(safe.left + margin, clear.bottom + margin, safe.right - margin, safe.bottom)
        } else {
            IntRect(max(safe.right - margin - column, clear.right + margin), safe.top + margin, safe.right - margin, safe.bottom - margin)
        }
}

/** The heights given to the elements that give way (VIEW-11), in px; null where hidden. */
internal data class Allotment(val status: Int?, val top: Int?, val debug: Int?)

/**
 * Gives [room] px to the status card, the top card and the debug box of natural heights
 * [status], [top] and [debug] (null where not shown); each shown one costs its height and [gap].
 * When room runs short they give way in VIEW-11's order: the debug lines (down to [debugMin]),
 * then the top card scrolls, the status card scrolls (each down to [cardMin]), the top card
 * hides, the status card hides; last the debug box hides. A top card that its button opened
 * ([raised], VIEW-13) does not hide: the status card hides, then the debug box, and the top card
 * scrolls in what is left.
 */
internal fun allocate(
    room: Int,
    gap: Int,
    status: Int?,
    top: Int?,
    debug: Int?,
    cardMin: Int,
    debugMin: Int,
    raised: Boolean = false
): Allotment {
    fun cost(h: Int?): Int = if (h == null) 0 else h + gap

    var t = top
    var s = status
    var d = debug

    fun result(): Allotment = Allotment(s, t, d)
    fun fits(): Boolean = cost(t) + cost(s) + cost(d) <= room

    if (fits()) return result()
    // 1. The debug lines give way, down to the box's least height.
    if (debug != null) {
        val floor = min(debug, debugMin)
        d = max(floor, room - cost(t) - cost(s) - gap)
        if (fits()) return result()
    }
    // 2. and 3. The top card scrolls, then the status card, each down to its least height.
    if (top != null) {
        t = max(min(top, cardMin), room - cost(s) - cost(d) - gap)
        if (fits()) return result()
    }
    if (status != null) {
        s = max(min(status, cardMin), room - cost(t) - cost(d) - gap)
        if (fits()) return result()
    }
    if (raised && top != null) {
        // A card that its button opened never hides (VIEW-13): the status card hides, then the
        // debug box, and the card scrolls in the room that is left, however little.
        s = null
        t = max(min(top, cardMin), min(top, room - cost(d) - gap))
        if (fits()) return result()
        d = null
        t = max(0, min(top, room - gap))
        return result()
    }
    // 4. The top card hides; the status card takes the room up to its natural height.
    t = null
    if (status != null) {
        s = max(min(status, cardMin), min(status, room - cost(d) - gap))
        if (fits()) return result()
    }
    // 5. The status card hides.
    s = null
    if (fits()) return result()
    // Last, the debug box.
    d = null
    return result()
}

/**
 * The measure policy of [MapChrome]: the compact or the wide layout of [ChromeFrame] inside the
 * safe area of [insets]. [topShown] tells whether the top slot holds a card; [raised], whether
 * the attribution card was opened by its button.
 */
internal class ChromePolicy(
    private val insets: WindowInsets,
    private val topShown: Boolean,
    private val raised: Boolean,
    private val boxes: ChromeBoxes? = null,
    private val onTopShown: (Boolean) -> Unit = {}
) : MultiContentMeasurePolicy {
    override fun MeasureScope.measure(measurables: List<List<Measurable>>, constraints: Constraints): MeasureResult {
        val width = constraints.maxWidth
        val height = constraints.maxHeight
        val safe = IntRect(
            insets.getLeft(this, layoutDirection).coerceAtMost(width),
            insets.getTop(this).coerceAtMost(height),
            (width - insets.getRight(this, layoutDirection)).coerceAtLeast(0),
            (height - insets.getBottom(this)).coerceAtLeast(0)
        )
        val frame = ChromeFrame(width, height, safe, density)
        val placed = ArrayList<Pair<Placeable, Pair<Int, Int>>>()
        fun slot(i: Int): Measurable? = measurables.getOrNull(i)?.firstOrNull()

        // The controls' column: the fixed elements, then the elements that give way.
        val col = frame.controls
        val gap = frame.margin
        val colWidth = max(0, col.width)
        val fixedWidth = max(0, frame.fixedRight - col.left)
        var y = col.top
        val settings = slot(Slot.SETTINGS)?.measure(Constraints())
        val pillWidth = max(0, fixedWidth - (settings?.let { it.width + gap } ?: 0))
        val pill = slot(Slot.PILL)?.measure(Constraints(minWidth = pillWidth, maxWidth = pillWidth))
        val rowHeight = max(pill?.height ?: 0, settings?.height ?: 0)
        pill?.let { placed += it to (col.left to y + (rowHeight - it.height) / 2) }
        settings?.let { placed += it to (col.left + pillWidth + gap to y + (rowHeight - it.height) / 2) }
        y += rowHeight + gap
        slot(Slot.TOGGLE)?.measure(Constraints(maxWidth = fixedWidth))?.let {
            placed += it to (col.left to y)
            y += it.height + gap
        }
        val offline = slot(Slot.OFFLINE)?.measure(Constraints(minWidth = fixedWidth, maxWidth = fixedWidth))
        val status = slot(Slot.STATUS)
        val top = if (topShown) slot(Slot.TOP) else null
        val debug = slot(Slot.DEBUG)
        val room = col.bottom + gap - y - (offline?.let { it.height + gap } ?: 0)
        val allotment = allocate(
            room = room,
            gap = gap,
            status = status?.let { natural(it, colWidth, room) },
            top = top?.let { natural(it, colWidth, room) },
            debug = debug?.let { natural(it, colWidth, room) },
            cardMin = frame.px(ChromeMetrics.CARD_MIN_PT),
            debugMin = frame.px(ChromeMetrics.DEBUG_MIN_PT),
            raised = raised
        )
        fun fill(m: Measurable?, h: Int?): Placeable? = when {
            m == null -> null
            h == null -> m.measure(Constraints.fixed(0, 0)).let { null }
            else -> m.measure(Constraints(minWidth = colWidth, maxWidth = colWidth, maxHeight = max(0, h)))
        }
        val statusP = fill(status, allotment.status)
        val topP = fill(top, allotment.top)
        if (!topShown) slot(Slot.TOP)?.measure(Constraints.fixed(0, 0))
        val debugP = when {
            debug == null -> null
            allotment.debug == null -> debug.measure(Constraints.fixed(0, 0)).let { null }
            else -> debug.measure(Constraints(maxWidth = colWidth, maxHeight = max(0, allotment.debug)))
        }
        for (p in listOf(statusP, offline, topP, debugP)) {
            if (p == null) continue
            placed += p to (col.left to y)
            y += p.height + gap
        }

        onTopShown(topP != null)

        // The panel with the buttons and the notices above it.
        val area = frame.panelArea
        val location = slot(Slot.LOCATION)?.measure(Constraints())
        val attributionButton = slot(Slot.ATTRIBUTION_BUTTON)?.measure(Constraints())
        val buttonsWidth =
            listOfNotNull(location, attributionButton).sumOf { it.width + gap } -
                if (location != null || attributionButton != null) gap else 0
        val noticeWidth = max(0, area.width - buttonsWidth - if (buttonsWidth > 0) gap else 0)
        val notices = slot(Slot.NOTICES)?.measure(Constraints(maxWidth = noticeWidth))
        val buttonsHeight = listOfNotNull(location, attributionButton, notices).maxOfOrNull { it.height } ?: 0
        val above = if (buttonsHeight > 0) buttonsHeight + gap else 0
        val panelSlot = slot(Slot.PANEL)
        val panelTop: Int
        if (frame.kind == ChromeKind.COMPACT) {
            val panelWidth = max(0, safe.width)
            val band = height - safe.bottom
            val most = max(0, safe.bottom - area.top - above)
            val content = panelSlot?.let { min(natural(it, panelWidth, most), most) } ?: 0
            val panel = panelSlot?.measure(Constraints.fixed(panelWidth, content + band))
            panelTop = height - (panel?.height ?: 0)
            panel?.let { placed += it to (safe.left to panelTop) }
        } else {
            val most = max(0, area.height - above)
            val panel = panelSlot?.measure(Constraints(minWidth = max(0, area.width), maxWidth = max(0, area.width), maxHeight = most))
            panelTop = area.bottom - (panel?.height ?: 0)
            panel?.let { placed += it to (area.left to panelTop) }
        }
        val rowBottom = panelTop - gap
        var x = area.right
        for (b in listOfNotNull(location, attributionButton)) {
            x -= b.width
            placed += b to (x to rowBottom - b.height)
            x -= gap
        }
        notices?.let { placed += it to (area.left to rowBottom - it.height) }

        // The sun line stops before the floating elements (INFO-10).
        boxes?.placed(
            placed.filter { (p, _) -> p.width > 0 && p.height > 0 }.map { (p, at) ->
                Rect(at.first.toFloat(), at.second.toFloat(), (at.first + p.width).toFloat(), (at.second + p.height).toFloat())
            }
        )
        return layout(width, height) {
            for ((p, at) in placed) p.place(at.first, at.second)
        }
    }

    /**
     * The natural height of [m] at [width]: its maximum intrinsic height; [otherwise] where it
     * cannot tell one (a `SubcomposeLayout` inside).
     */
    private fun natural(m: Measurable, width: Int, otherwise: Int): Int = try {
        m.maxIntrinsicHeight(width)
    } catch (e: IllegalStateException) {
        max(0, otherwise)
    }
}
