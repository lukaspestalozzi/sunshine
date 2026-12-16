package sunshine.harness.stub

import android.content.Context
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.size
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.MutableState
import androidx.compose.runtime.mutableStateOf
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Paint
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.clipRect
import androidx.compose.ui.graphics.drawscope.drawIntoCanvas
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.SemanticsPropertyReceiver
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import java.time.Instant
import java.time.LocalDate
import java.time.LocalTime
import java.util.WeakHashMap
import kotlin.math.floor
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sqrt
import sunshine.app.AppGraph
import sunshine.app.SunshineApplication
import sunshine.app.state.CameraState
import sunshine.app.state.Page
import sunshine.app.testhook.Computation
import sunshine.app.testhook.ComputationKind
import sunshine.app.testhook.DrawnTile
import sunshine.app.testhook.SunshineSemantics
import sunshine.app.testhook.TapeStep
import sunshine.app.testhook.TestIds
import sunshine.core.Camera
import sunshine.core.LatLon
import sunshine.core.TileKey
import sunshine.harness.geo.Mercator
import sunshine.harness.geo.Position
import sunshine.harness.run.JsonObject
import sunshine.harness.ui.MapRead

/**
 * The self-test's stand-in for the map screen (package 13, design D6.2): a stage with `"map": {…}`
 * shows this screen in place of the stub's column. It has no behaviour beyond what its stage
 * says, and draws what the map's steps read: `#map` fills the window with white map tiles and
 * reports each frame to the hook with the camera of `AppGraph` and the tiles that it draws
 * (STEPS.md 4.6 item 9); the overlay's regions over them at the stored `Overlay opacity`;
 * `#crosshair` at the map's centre; the sun line and `#sun-symbol` by `#sun-line`'s readable
 * states; `#position-dot` and `#position-accuracy` at a map position; the floating
 * `#settings-button`, and `#sun-panel` with `#location-button`, `#sun-state` and the time tape.
 * Readable states come from the stub's table (the stage's `elements`, changed by its actions); an
 * element marked absent there is not shown.
 *
 * The stage's `"map"` object, every member optional:
 *
 * - `camera`: `[lat, lon, zoom]`, set at each launch; `opacity`: the stored `Overlay opacity` in %;
 * - `overlay`: regions, each `{"class": "shade"|"unknown"|"blend"|"fog"|"fog-tint", "rect"?: [l, t, r, b]}`
 *   in pt from the crosshair (the whole map without `rect`); `blend` is Shade at half the opacity
 *   (a smoothed edge), `fog` a blank map tile, `fog-tint` Fog at the opacity without stripes;
 * - `tiles`: `{"zoomShift": n, "scale": f, "offsetPt": d}` to draw wrong tiles;
 * - `keepScreenOn`: true keeps the screen on through the root view;
 * - `dot`: `{"at": [lat, lon], "accuracyM": m}`;
 * - `tape`: `{"stepMin": s, "states": [["HH:mm", state], …], "needle": "HH:mm[:ss]", "labels"?: […]}`
 *   for the day of S at the launch in the app's zone;
 * - `computations`: `[{"kind": "sun-and-shade"|"horizon", "day"?, "step"?, "event": "start"|"end"|"abandon", "unknown"?}]`,
 *   reported at each launch; `step` in minutes from the day's start;
 * - `at`: `[{"ms": n, <change>}]`, each on S n ms after each launch: `camera`, `overlay`, `arrow`
 *   (true: an arrow beside the dot), `computations`;
 * - `returnMove`: `[lat, lon, zoom]`: the camera moves there 100 ms after `#settings-back`;
 * - `works`: the stand-in works of the timing steps (`StubWorks`).
 *
 * `#settings-button` opens Settings through the app's `Router`, which shows `#settings-page` with
 * `#settings-back` in place of the map; `#settings-back` returns to the map.
 */
class StubMap(private val stub: StubApp, private val context: Context, private val config: JsonObject) {
    private val app: SunshineApplication get() = context.applicationContext as SunshineApplication

    /** The app's graph (built at its first use, as `StubGestures` does). */
    val graph: AppGraph get() = app.graph

    val overlay = mutableStateOf(regions(config.listOrNull("overlay")))
    val arrow = mutableStateOf(false)
    val tape = mutableStateOf<Tape?>(null)

    /** The stand-in works (steps 195 to 198). */
    private val works: StubWorks? = if (config.has("works")) StubWorks(config.obj("works")) else null

    /** One region of the overlay. */
    data class Region(val cls: String, val rect: Rect?)

    /** The time tape's readable states. */
    data class Tape(val steps: List<TapeStep>, val needleMs: Long, val labels: List<String>)

    /** A launch: the activity's screen is composed. Sets the camera, the opacity, the tape, reports the computations, starts the timers. */
    fun launched() {
        val p = app.platform
        config.listOrNull("camera")?.let { moveCamera(camera(it)) }
        if (config.has("opacity")) graph.settings.update { it.copy(overlayOpacityPercent = config.int("opacity")) }
        tape.value = config.takeIf { it.has("tape") }?.let { tapeOf(it.obj("tape")) }
        config.takeIf { it.has("computations") }?.let { report(it.objects("computations")) }
        if (config.has("at")) {
            for (change in config.objects("at")) p.clock.schedule(change.long("ms"), "stub map change") { apply(change) }
        }
        works?.install(p)
    }

    private fun apply(change: JsonObject) {
        change.listOrNull("camera")?.let { moveCamera(camera(it)) }
        if (change.has("overlay")) overlay.value = regions(change.list("overlay"))
        if (change.has("arrow")) arrow.value = change.boolean("arrow")
        if (change.has("computations")) report(change.objects("computations"))
    }

    /** `#settings-button`: Settings opens. */
    fun openSettings() {
        graph.router.open(Page.SETTINGS)
    }

    /** `#settings-back`: the map returns; with `returnMove`, the camera moves 100 ms later. */
    fun back() {
        graph.router.open(Page.MAP)
        config.listOrNull("returnMove")?.let { target ->
            app.platform.clock.schedule(RETURN_MOVE_MS, "stub map return move") { moveCamera(camera(target)) }
        }
    }

    private fun report(list: List<JsonObject>) {
        val p = app.platform
        val hook = p.hook ?: return
        val dayStart = dayStart()
        for (c in list) {
            val kind = if (c.string("kind") == "horizon") ComputationKind.HORIZON else ComputationKind.SUN_AND_SHADE
            val step = if (c.has("step")) dayStart + c.long("step") * 60_000L else null
            val unknown = c.has("unknown") && c.boolean("unknown")
            val computation = Computation(kind, c.stringOrNull("day"), step, unknown)
            when (c.string("event")) {
                "start" -> hook.computationStarted(computation, p.clock.nowMs())
                "end" -> hook.computationEnded(computation, p.clock.nowMs(), finished = true)
                else -> hook.computationEnded(computation, p.clock.nowMs(), finished = false)
            }
        }
    }

    private fun dayStart(): Long {
        val p = app.platform
        val date = Instant.ofEpochMilli(p.clock.nowMs()).atZone(p.clock.zone()).toLocalDate()
        return date.atStartOfDay(p.clock.zone()).toInstant().toEpochMilli()
    }

    private fun tapeOf(t: JsonObject): Tape {
        val p = app.platform
        val zone = p.clock.zone()
        val date: LocalDate = Instant.ofEpochMilli(p.clock.nowMs()).atZone(zone).toLocalDate()
        val start = date.atStartOfDay(zone).toInstant().toEpochMilli()
        val end = date.plusDays(1).atStartOfDay(zone).toInstant().toEpochMilli()
        val stepMs = t.long("stepMin") * 60_000L
        val marks = t.list("states").map { m ->
            val pair = m as List<*>
            date.atTime(LocalTime.parse(pair[0] as String)).atZone(zone).toInstant().toEpochMilli() to pair[1] as String
        }
        val steps = generateSequence(start) { it + stepMs }.takeWhile { it < end }.map { s ->
            TapeStep(s, marks.lastOrNull { it.first <= s }?.second ?: "not computed")
        }.toList()
        val needle = date.atTime(LocalTime.parse(t.string("needle"))).atZone(zone).toInstant().toEpochMilli()
        val labels =
            if (t.has("labels")) {
                t.list("labels").map { it as String }
            } else {
                generateSequence(start) { it + 3_600_000L }.takeWhile { it < end }
                    .map { Instant.ofEpochMilli(it).atZone(zone).hour.toString() }.toList()
            }
        return Tape(steps, needle, labels)
    }

    /** Moves the app's camera through `CameraState.moveTo`; until that has a body (package 21), through the state behind it. */
    private fun moveCamera(to: Camera) {
        val state = graph.camera
        val before = state.camera.value
        state.moveTo(to)
        if (state.camera.value != before || to == before) return
        val field = CameraState::class.java.getDeclaredField("currentCamera").apply { isAccessible = true }
        @Suppress("UNCHECKED_CAST")
        (field.get(state) as MutableState<Camera>).value = to
    }

    /** The tiles that a frame at [camera] draws over [size] px, at [density] px per pt (EARTH-4), changed as `tiles` says. */
    fun tiles(camera: Camera, size: Size, density: Float): List<DrawnTile> {
        val t = if (config.has("tiles")) config.obj("tiles") else null
        val shift = t?.takeIf { it.has("zoomShift") }?.int("zoomShift") ?: 0
        val scale = (t?.raw("scale") as? Number)?.toDouble() ?: 1.0
        val off = (t?.raw("offsetPt") as? Number)?.toDouble() ?: 0.0
        val tz = MapRead.tileZoom(camera.zoom) + shift
        val n = 1 shl tz
        val world = Mercator.worldPt(camera.zoom)
        val tilePt = world / n
        val wPt = size.width / density
        val hPt = size.height / density
        val left0 = wPt / 2 - Mercator.x(camera.center.lon) * world
        val top0 = hPt / 2 - Mercator.y(camera.center.lat) * world
        val out = ArrayList<DrawnTile>()
        val x0 = max(0, floor(-left0 / tilePt).toInt())
        val x1 = min(n - 1, floor((wPt - left0) / tilePt).toInt())
        val y0 = max(0, floor(-top0 / tilePt).toInt())
        val y1 = min(n - 1, floor((hPt - top0) / tilePt).toInt())
        for (y in y0..y1) {
            for (x in x0..x1) {
                val l = left0 + x * tilePt + off
                val tp = top0 + y * tilePt
                out += DrawnTile(TileKey(tz, x, y), l, tp, l + tilePt * scale, tp + tilePt * scale)
            }
        }
        return out
    }

    /** Reports a frame to the hook: S now, the camera, the tiles (STEPS.md 4.6 item 9). */
    fun frame(camera: Camera, size: Size, density: Float) {
        val p = app.platform
        p.hook?.frame(p.clock.nowMs(), camera, tiles(camera, size, density))
    }

    /** Whether the stage keeps the screen on. */
    val keepScreenOn: Boolean get() = config.has("keepScreenOn") && config.boolean("keepScreenOn")

    /** The dot's position and the accuracy circle's radius in m, or null. */
    val dot: Pair<Position, Double>? = config.takeIf { it.has("dot") }?.obj("dot")?.let { d ->
        val at = d.list("at").map { (it as Number).toDouble() }
        Position(at[0], at[1]) to ((d.raw("accuracyM") as? Number)?.toDouble() ?: 0.0)
    }

    /** The element [id] of the stub's table, or null when absent. */
    fun element(id: String): StubApp.Element? = stub.elements[id]?.takeIf { !it.absent }

    /** A tap on [id], reported to the stub. */
    fun tapped(id: String) = stub.tapped(id)

    companion object {
        private val byStub = WeakHashMap<StubApp, StubMap?>()

        /** When the camera moves after a return with `returnMove`, in ms. */
        const val RETURN_MOVE_MS = 100L

        /** The map's stand-in of [stub]'s stage, or null when its stage has no `"map"`. */
        fun of(stub: StubApp, context: Context): StubMap? = synchronized(byStub) {
            byStub.getOrPut(stub) { stub.stage?.takeIf { it.has("map") }?.let { StubMap(stub, context, it.obj("map")) } }
        }

        private fun camera(v: List<Any?>): Camera {
            val n = v.map { (it as Number).toDouble() }
            return Camera(LatLon(n[0], n[1]), n[2])
        }

        private fun regions(list: List<Any?>?): List<Region> = list.orEmpty().map { r ->
            val o = JsonObject.of(r, "map.overlay")
            val rect = o.listOrNull("rect")?.map { (it as Number).toFloat() }?.let { Rect(it[0], it[1], it[2], it[3]) }
            Region(o.string("class"), rect)
        }

        /** LOOK-1's colours, and the stand-in's grey for its floating elements. */
        val INK = Color(0xFF14202B)
        val HERE = Color(0xFFD42A20)
        val SHADE = Color(0xFF3A6496)
        val FOG = Color(0xFFE1E6EB)
        val HATCH = Color(0xFF66717D)
        val PANEL = Color(0xFFC8C8C8)
    }
}

/** The map screen of the map's stage (see [StubMap]). */
@Composable
fun StubMapScreen(map: StubMap) {
    DisposableEffect(map) {
        map.launched()
        onDispose {}
    }
    val view = LocalView.current
    DisposableEffect(map.keepScreenOn) {
        view.keepScreenOn = map.keepScreenOn
        onDispose { view.keepScreenOn = false }
    }
    if (map.graph.router.page.value != Page.MAP) {
        Box(Modifier.fillMaxSize().background(Color.White).testTag(TestIds.SETTINGS_PAGE)) {
            Box(
                Modifier.testTag(TestIds.SETTINGS_BACK).size(48.dp).background(StubMap.PANEL).clickable {
                    map.tapped(TestIds.SETTINGS_BACK)
                    map.back()
                }
            )
        }
        return
    }
    BoxWithConstraints(Modifier.fillMaxSize().background(Color.White)) {
        val density = LocalDensity.current.density
        val camera = map.graph.camera.camera.value
        val opacity = map.graph.settings.values.value.overlayOpacityPercent / 100f
        val regions = map.overlay.value
        val arrow = map.arrow.value
        val line = map.element(TestIds.SUN_LINE)
        val azimuth = (line?.states?.get("azimuth") as? Number)?.toDouble()
        val length = (line?.states?.get("length") as? Number)?.toDouble()
        val centre = Offset(constraints.maxWidth / density / 2, constraints.maxHeight / density / 2)
        val dotAt = map.dot?.let { (p, _) ->
            val (dx, dy) = Mercator.offsetPt(Position(camera.center.lat, camera.center.lon), p, camera.zoom)
            Offset((centre.x + dx).toFloat(), (centre.y + dy).toFloat())
        }
        val radiusPt = map.dot?.let { (p, m) -> (m / MapRead.metresPerPt(p.lat, camera.zoom)).toFloat() } ?: 0f
        val accuracy = map.element(TestIds.POSITION_ACCURACY) != null
        val dot = map.element(TestIds.POSITION_DOT) != null
        Canvas(Modifier.fillMaxSize().testTag(TestIds.MAP)) {
            drawRect(Color.White)
            for (r in regions) region(r, centre, opacity)
            // The crosshair.
            val c = centre * density
            drawLine(StubMap.INK, c - Offset(12 * density, 0f), c + Offset(12 * density, 0f), 2 * density)
            drawLine(StubMap.INK, c - Offset(0f, 12 * density), c + Offset(0f, 12 * density), 2 * density)
            if (azimuth != null && length != null) {
                val end = MapRead.lineEnd(c, azimuth, length * density)
                drawLine(StubMap.INK, c, end, 2 * density)
                drawCircle(StubMap.INK, 10 * density, end)
            }
            dotAt?.let { d ->
                if (accuracy) drawCircle(StubMap.HERE.copy(alpha = 0.2f), radiusPt * density, d * density)
                if (dot) drawCircle(StubMap.HERE, 8 * density, d * density)
                if (arrow) {
                    val tip = (d + Offset(0f, -30f)) * density
                    val path = Path().apply {
                        moveTo(tip.x, tip.y)
                        lineTo(tip.x - 8 * density, tip.y + 14 * density)
                        lineTo(tip.x + 8 * density, tip.y + 14 * density)
                        close()
                    }
                    drawPath(path, StubMap.INK)
                }
            }
            map.frame(camera, size, density)
        }
        // The map's elements, as boxes with their readable states.
        MapBox(centre, 24.dp, TestIds.CROSSHAIR, map)
        if (line != null && azimuth != null && length != null) {
            val end = MapRead.lineEnd(centre, azimuth, length)
            val box = Rect(min(centre.x, end.x), min(centre.y, end.y), max(centre.x, end.x), max(centre.y, end.y)).inflate(1f)
            Box(
                Modifier.offset(box.left.dp, box.top.dp).size(box.width.dp, box.height.dp).testTag(TestIds.SUN_LINE)
                    .semantics { stubStates(line.states) }
            )
            MapBox(end, 20.dp, TestIds.SUN_SYMBOL, map)
        }
        dotAt?.let { d ->
            if (accuracy) MapBox(d, (2 * radiusPt).dp, TestIds.POSITION_ACCURACY, map)
            if (dot) MapBox(d, 16.dp, TestIds.POSITION_DOT, map)
        }
        // The floating elements.
        Box(
            Modifier.align(Alignment.TopEnd).offset((-16).dp, 16.dp).size(48.dp).background(StubMap.PANEL)
                .testTag(TestIds.SETTINGS_BUTTON).clickable {
                    map.tapped(TestIds.SETTINGS_BUTTON)
                    map.openSettings()
                }
        )
        Box(Modifier.align(Alignment.BottomCenter).fillMaxWidth().height(160.dp).background(StubMap.PANEL).testTag(TestIds.SUN_PANEL)) {
            map.element(TestIds.LOCATION_BUTTON)?.let { e ->
                Box(Modifier.align(Alignment.TopEnd).size(48.dp).testTag(TestIds.LOCATION_BUTTON).semantics { stubStates(e.states) })
            }
            map.element(TestIds.SUN_STATE)?.let { e ->
                Box(Modifier.align(Alignment.TopStart).size(64.dp, 24.dp).testTag(TestIds.SUN_STATE).semantics { stubStates(e.states) })
            }
            map.tape.value?.let { t ->
                Box(
                    Modifier.align(Alignment.BottomCenter).fillMaxWidth().height(64.dp).testTag(TestIds.TIME_TAPE).semantics {
                        set(SunshineSemantics.NeedleTime, t.needleMs)
                        set(SunshineSemantics.HourLabels, t.labels)
                    }
                ) {
                    Box(
                        Modifier.fillMaxWidth().height(24.dp).testTag(TestIds.TIME_TAPE_STRIP).semantics {
                            set(SunshineSemantics.Steps, t.steps)
                        }
                    )
                    Box(Modifier.align(Alignment.Center).size(2.dp, 64.dp).testTag(TestIds.TIME_TAPE_NEEDLE))
                }
            }
        }
    }
}

/** A box of [size] centred on [at] (pt in the map), tagged [id], with the stub's readable states of [id]. */
@Composable
private fun MapBox(at: Offset, size: Dp, id: String, map: StubMap) {
    val states = map.element(id)?.states.orEmpty()
    Box(Modifier.offset(at.x.dp - size / 2, at.y.dp - size / 2).size(size).testTag(id).semantics { stubStates(states) })
}

/** Sets the readable states of 10.3 that the stub's table holds for an element. */
private fun SemanticsPropertyReceiver.stubStates(states: Map<String, Any?>) {
    for ((name, value) in states) {
        when (name) {
            SunshineSemantics.Azimuth.name -> set(SunshineSemantics.Azimuth, (value as Number).toDouble())
            SunshineSemantics.Length.name -> set(SunshineSemantics.Length, (value as Number).toDouble())
            SunshineSemantics.Style.name -> set(SunshineSemantics.Style, value as String)
            SunshineSemantics.Fill.name -> set(SunshineSemantics.Fill, value as String)
            SunshineSemantics.State.name -> set(SunshineSemantics.State, value as String)
            SunshineSemantics.Age.name -> set(SunshineSemantics.Age, value as String)
            SunshineSemantics.Symbol.name -> set(SunshineSemantics.Symbol, value as String)
            SunshineSemantics.Icon.name -> set(SunshineSemantics.Icon, value as String)
            SunshineSemantics.SymbolSet.name -> set(SunshineSemantics.SymbolSet, value as String)
            else -> throw IllegalArgumentException("the map's stand-in sets no readable state $name")
        }
    }
}

/** One region of the overlay over white at [opacity] (LOOK-1, LOOK-3; the hatching: 2 pt of Hatch every 8 pt at 45°). */
private fun DrawScope.region(r: StubMap.Region, centrePt: Offset, opacity: Float) {
    val d = density
    val box =
        r.rect?.let {
            Rect((centrePt.x + it.left) * d, (centrePt.y + it.top) * d, (centrePt.x + it.right) * d, (centrePt.y + it.bottom) * d)
        }
            ?: Rect(Offset.Zero, size)
    clipRect(box.left, box.top, box.right, box.bottom) {
        when (r.cls) {
            "shade" -> drawRect(StubMap.SHADE, box.topLeft, box.size, alpha = opacity)

            "blend" -> drawRect(StubMap.SHADE, box.topLeft, box.size, alpha = opacity / 2)

            "fog" -> drawRect(StubMap.FOG, box.topLeft, box.size)

            "fog-tint" -> drawRect(StubMap.FOG, box.topLeft, box.size, alpha = opacity)

            "unknown" -> drawIntoCanvas { canvas ->
                // The pattern is drawn opaque into a layer, which is laid over white at the opacity.
                canvas.saveLayer(box, Paint().apply { alpha = opacity })
                drawRect(StubMap.FOG, box.topLeft, box.size)
                val across = 2 * d * SQRT2
                val period = 8 * d * SQRT2
                var k = floor((box.left - box.bottom) / period) * period
                while (k < box.right - box.top + period) {
                    // A stripe along the lines x − y = k to k + across.
                    val path = Path().apply {
                        moveTo(k + box.top, box.top)
                        lineTo(k + across + box.top, box.top)
                        lineTo(k + across + box.bottom, box.bottom)
                        lineTo(k + box.bottom, box.bottom)
                        close()
                    }
                    drawPath(path, StubMap.HATCH)
                    k += period
                }
                canvas.restore()
            }

            else -> throw IllegalArgumentException("no overlay class ${r.cls} in the map's stand-in")
        }
    }
}

private val SQRT2 = sqrt(2f)
