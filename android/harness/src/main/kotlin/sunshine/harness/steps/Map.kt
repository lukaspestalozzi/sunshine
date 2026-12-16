package sunshine.harness.steps

import android.view.View
import android.view.ViewGroup
import android.view.WindowManager
import androidx.compose.ui.geometry.Rect
import java.time.Instant
import kotlin.math.abs
import kotlin.math.hypot
import kotlin.math.max
import kotlin.math.min
import sunshine.app.testhook.ComputationKind
import sunshine.app.testhook.SunshineSemantics
import sunshine.app.testhook.SunshineValues
import sunshine.app.testhook.TestIds
import sunshine.core.Camera
import sunshine.harness.app.HarnessHook
import sunshine.harness.device.Device
import sunshine.harness.device.NotYet
import sunshine.harness.geo.Mercator
import sunshine.harness.geo.Position
import sunshine.harness.run.ComputationWord
import sunshine.harness.run.Count
import sunshine.harness.run.InstantSpec
import sunshine.harness.run.PointSpec
import sunshine.harness.run.Registry
import sunshine.harness.run.ScenarioRun
import sunshine.harness.run.StateWord
import sunshine.harness.run.StepContext
import sunshine.harness.run.StepFailed
import sunshine.harness.run.Target
import sunshine.harness.run.Tolerance
import sunshine.harness.run.WallTime
import sunshine.harness.ui.Gestures
import sunshine.harness.ui.MapRead
import sunshine.harness.ui.MapRead.Companion.hex

/**
 * The map, the overlay, the sun line, the strip and the position (STEPS.md 6.12; package 13):
 * steps 141 to 162, 235 to 242, 247 and 261. Each check reads the state at idle and never waits.
 * The camera comes from `AppGraph` (4.6 item 3), the frames and computations from the hook
 * (`HarnessHook`, `app/Frames.kt`), pixels from the shot (`ui/MapRead.kt`), states from the
 * readable states of 10.3.
 *
 * On the JVM, step 161 reads the activity's window as Robolectric keeps it, and step 162 the
 * activity's lifecycle as `JvmAppProcess` models it (STEPS.md 4.8). Step 239 needs a shot after
 * every frame of the map, which only the JVM run takes (`Frames`): on the emulator it is left to
 * package 32.
 */
fun mapSteps(r: Registry) = MapSteps.register(r)

private object MapSteps {
    /** STEPS.md 3.8's defaults. */
    const val CENTRE_DEG = 0.0001
    const val ZOOM = 0.01
    const val SIZE_PT = 0.5
    const val AZIMUTH_DEG = 1.0
    const val RADIUS_SHARE = 0.10

    /** Step 144's square, in pt. */
    const val SQUARE_PT = 16.0

    /** Step 235's disc, in pt. */
    const val DIRECTION_PT = 48.0

    fun register(r: Registry) {
        camera(r)
        overlay(r)
        sunLine(r)
        strip(r)
        position(r)
        app(r)
        frames(r)
        computations(r)
    }

    // --- 141 to 143, 247: the camera -----------------------------------------------------------

    private fun camera(r: Registry) {
        // 141 `the map centre is {position}( {tolerance})`: latitude and longitude, each within the tolerance.
        r.step(141) {
            val expected = param<Position>(0)
            val tol = degrees(this, 1, CENTRE_DEG)
            val (centre, zoom) = read(run).camera()
            val dLat = abs(centre.lat - expected.lat)
            val dLon = abs(Gestures.lonDiff(centre.lon, expected.lon))
            expect(dLat <= tol + EPS && dLon <= tol + EPS) {
                "the map centre is ${Gestures.deg(Position(centre.lat, centre.lon))} at map zoom ${Gestures.fmt(zoom)}, expected " +
                    "${Gestures.deg(expected)} (±${num(tol)}°; off by ${six(dLat)}° in latitude and ${six(dLon)}° in longitude)"
            }
        }

        // 142 `the map zoom is {zoom}( {tolerance})`.
        r.step(142) {
            val expected = param<Double>(0)
            val tol = plain(this, 1, ZOOM)
            val zoom = read(run).camera().second
            expect(abs(zoom - expected) <= tol + EPS) { "the map zoom is ${six(zoom)}, expected ${num(expected)} (±${num(tol)})" }
        }

        // 143 `the map is north-up and flat`: the camera has no bearing or tilt (its type has none, or both are 0), and
        // the last frame shows the camera that the map shows now, its tiles laid on the grid of a north-up, flat map.
        r.step(143) {
            val read = read(run)
            val (centre, zoom) = read.camera()
            turned(run)?.let { fail(it) }
            val last = run.world.hook.frames.lastOrNull() ?: fail("the map has drawn no frame, so it shows nothing north-up and flat")
            sameCamera(last.camera, centre, zoom)?.let { fail("the map's last frame ${atS(run, last.atMs)} shows $it") }
            gridFault(run, last)?.let { fail("the map's last frame ${atS(run, last.atMs)} is not north-up and flat: $it") }
        }

        // 247 `the map centre's latitude is between {angle} and {angle}`: both ends included, whatever the longitude.
        r.step(247) {
            val a = param<Double>(0)
            val b = param<Double>(1)
            val lat = read(run).camera().first.lat
            expect(lat >= min(a, b) - EPS && lat <= max(a, b) + EPS) {
                "the map centre's latitude is ${ten(lat)}°, expected between ${ten(a)}° and ${ten(b)}°"
            }
        }
    }

    // --- 144 to 146: the overlay's pixels --------------------------------------------------------

    private fun overlay(r: Registry) {
        // 144 `the overlay shows sun/shade/unknown around {point}`: every counted pixel of the 16 × 16 pt square.
        r.step(144) {
            val cls = overlayClass(alt(0))
            val spec = param<PointSpec>(0)
            val read = read(run)
            val p = read.point(spec)
            val half = (SQUARE_PT / 2 * read.density).toFloat()
            val square = Rect(p.x - half, p.y - half, p.x + half, p.y + half)
            checkClass(read, cls, square, "around ${step.args[0]?.text ?: "the point"}")
        }

        // 145 `the overlay shows sun/shade/unknown in the whole visible area`: every counted pixel of the map.
        r.step(145) {
            checkClass(read(run), overlayClass(alt(0)), null, "in the whole visible area")
        }

        // 146 `the map shows no pixel of the colour {colour}`: no counted pixel within ±8 per channel of it.
        r.step(146) {
            val colour = param<Int>(0)
            val read = read(run)
            val counted = read.counted()
            var n = 0
            var hits = 0
            var first: String? = null
            counted.forEach { x, y, c ->
                n++
                if (MapRead.near(c, colour, MapRead.CHANNEL)) {
                    hits++
                    if (first == null) first = "${counted.ptOf(x, y, read.density)} is ${hex(c)}"
                }
            }
            if (n == 0) fail(NOTHING_COUNTED)
            expect(hits == 0) {
                "$hits of $n counted pixels of the map are within ±${MapRead.CHANNEL} per channel of ${hex(colour)}, " +
                    "e.g. the pixel at $first"
            }
        }
    }

    private fun overlayClass(word: String?): MapRead.OverlayClass =
        MapRead.OverlayClass.entries.firstOrNull { it.word == word } ?: throw StepFailed("no overlay class `$word`")

    /**
     * Every counted pixel inside [region] (px; null: the whole map) is of [cls]; unknown also needs a pixel near Fog and one
     * near Hatch.
     */
    private fun StepContext.checkClass(read: MapRead, cls: MapRead.OverlayClass, region: Rect?, where: String) {
        val palette = MapRead.Palette(read.opacityPercent())
        val counted = read.counted()
        var n = 0
        var wrong = 0
        var first: String? = null
        var nearFog = false
        var nearHatch = false
        val visit: (Int, Int, Int) -> Unit = { x, y, c ->
            n++
            val ok = when (cls) {
                MapRead.OverlayClass.SUN -> MapRead.near(c, MapRead.SUN, MapRead.CHANNEL)
                MapRead.OverlayClass.SHADE -> MapRead.near(c, palette.shade, MapRead.CHANNEL)
                MapRead.OverlayClass.UNKNOWN -> MapRead.mixOf(c, palette.fog, palette.hatch, MapRead.CHANNEL)
            }
            if (cls == MapRead.OverlayClass.UNKNOWN) {
                if (MapRead.near(c, palette.fog, MapRead.CHANNEL)) nearFog = true
                if (MapRead.near(c, palette.hatch, MapRead.CHANNEL)) nearHatch = true
            }
            if (!ok) {
                wrong++
                if (first == null) first = "${counted.ptOf(x, y, read.density)} is ${hex(c)}"
            }
        }
        if (region == null) counted.forEach(visit) else counted.forEachIn(region, visit)
        if (n == 0) fail("the overlay $where has no counted pixel (STEPS.md 6.12), so it shows no ${cls.word}")
        expect(wrong == 0) {
            "the overlay $where is not ${cls.word}: $wrong of $n counted pixels are not within ±${MapRead.CHANNEL} per channel of " +
                "${palette.describe(cls)}, e.g. the pixel at $first"
        }
        if (cls == MapRead.OverlayClass.UNKNOWN) {
            expect(nearFog && nearHatch) {
                "the overlay $where is not the unknown hatching: none of its $n counted pixels is within ±${MapRead.CHANNEL} of " +
                    listOfNotNull(
                        if (nearFog) null else "Fog over white (${hex(palette.fog)})",
                        if (nearHatch) null else "Hatch over white (${hex(palette.hatch)})"
                    )
                        .joinToString(" and none of ")
            }
        }
    }

    // --- 147 to 149, 261: the sun line and its symbol -----------------------------------------------

    private fun sunLine(r: Registry) {
        // 147 `the sun line is solid/dashed/dotted`: its exposed style.
        r.step(147) {
            val style = read(run).state(TestIds.SUN_LINE, SunshineSemantics.Style)
            expect(style == alt(0)) { "the sun line is $style, expected ${alt(0)}" }
        }

        // 148 `the sun line points to the azimuth {angle}( {tolerance})`: around the circle; default ±1°.
        r.step(148) {
            val expected = param<Double>(0)
            val tol = degrees(this, 1, AZIMUTH_DEG)
            val azimuth = read(run).state(TestIds.SUN_LINE, SunshineSemantics.Azimuth)
            val off = sunshine.harness.geo.Distance.angleBetween(azimuth, expected)
            expect(off <= tol + EPS) {
                "the sun line points to the azimuth ${Gestures.fmt(azimuth)}°, expected ${num(expected)}° (±${num(tol)}°)"
            }
        }

        // 149 `the sun line is {n} pt long( {tolerance})`: its exposed length; default ±0.5 pt, a share in % of the expected length.
        r.step(149) {
            val expected = param<Double>(0)
            val tol = lengthTolerance(this, 1, expected)
            val length = read(run).state(TestIds.SUN_LINE, SunshineSemantics.Length)
            expect(abs(length - expected) <= tol + EPS) {
                "the sun line is ${Gestures.fmt(length)} pt long, expected ${Gestures.fmt(expected)} pt (±${Gestures.fmt(tol)} pt)"
            }
        }

        // 261 `the sun symbol's fill is sun/empty/night/hatched/fog`: its exposed fill.
        r.step(261) {
            val fill = read(run).state(TestIds.SUN_SYMBOL, SunshineSemantics.Fill)
            expect(fill == alt(0)) { "the sun symbol's fill is $fill, expected ${alt(0)}" }
        }
    }

    // --- 150 to 156, 236, 237: the strip, the needle, the badge ---------------------------------------

    private fun strip(r: Registry) {
        // 150 `the strip step at {time} is {state}`: the step that holds that time on the selected day.
        r.step(150) {
            val read = read(run)
            val strip = read.strip()
            val time = param<WallTime>(0)
            val state = param<StateWord>(1).words
            val i = holding(read, strip, time)
            expect(strip.states[i] == state) {
                "the strip step at ${show(time)} (${clock(run, strip.starts[i])}) is ${strip.states[i]}, expected $state"
            }
        }

        // 151 `the strip steps from {time} to {time} are {state}`: every step from the one holding the first time to the one
        // holding the second.
        r.step(151) {
            val read = read(run)
            val strip = read.strip()
            val from = param<WallTime>(0)
            val to = param<WallTime>(1)
            val state = param<StateWord>(2).words
            val a = holding(read, strip, from)
            val b = holding(read, strip, to)
            if (b < a) fail("${show(to)} lies before ${show(from)} on the selected day ${strip.date}")
            val wrong = (a..b).filter { strip.states[it] != state }
            expect(wrong.isEmpty()) {
                "${wrong.size} of the ${b - a + 1} strip steps from ${show(from)} to ${show(to)} are not $state: " +
                    wrong.take(5).joinToString(", ") { "${clock(run, strip.starts[it])} is ${strip.states[it]}" } +
                    if (wrong.size > 5) ", …" else ""
            }
        }

        // 152 `every/no strip step is {state}`.
        r.step(152) {
            val strip = read(run).strip()
            val state = param<StateWord>(0).words
            val matching = strip.states.indices.filter { strip.states[it] == state }
            if (alt(0) == "every") {
                val wrong = strip.states.indices.filter { strip.states[it] != state }
                expect(wrong.isEmpty()) {
                    "${wrong.size} of the ${strip.states.size} strip steps are not $state: " +
                        wrong.take(5).joinToString(", ") { "${clock(run, strip.starts[it])} is ${strip.states[it]}" } +
                        if (wrong.size > 5) ", …" else ""
                }
            } else {
                expect(matching.isEmpty()) {
                    "${matching.size} of the ${strip.states.size} strip steps are $state, expected none: " +
                        matching.take(5).joinToString(", ") { clock(run, strip.starts[it]) } + if (matching.size > 5) ", …" else ""
                }
            }
        }

        // 153 `the first/last strip step that is not {state} is between {time} and {time}`: its start, both ends included.
        r.step(153) {
            val read = read(run)
            val strip = read.strip()
            val state = param<StateWord>(0).words
            val from = read.instantOn(strip.date, param<WallTime>(1))
            val to = read.instantOn(strip.date, param<WallTime>(2))
            val others = strip.states.indices.filter { strip.states[it] != state }
            val which = alt(0)
            val i = (if (which == "first") others.firstOrNull() else others.lastOrNull())
                ?: fail("every strip step is $state, so there is no $which step that is not")
            val at = strip.starts[i]
            expect(at in from..to) {
                "the $which strip step that is not $state starts at ${clock(run, at)} (${strip.states[i]}), expected between " +
                    "${show(param<WallTime>(1))} and ${show(param<WallTime>(2))}"
            }
        }

        // 154 `the strip has {n} steps of {duration}`: the selected day's steps (CLOCK-3, CLOCK-4): its start plus k·s, every
        // k·s shorter than the day.
        r.step(154) {
            val strip = read(run).strip()
            val n = param<Double>(0)
            val s = param<Long>(1)
            val count = strip.starts.size
            val expected = generateSequence(strip.dayStartMs) { it + s }.takeWhile { it < strip.dayEndMs }.toList()
            expect(count.toDouble() == n) {
                "the strip has $count steps, expected ${Gestures.fmt(n)} (of ${s / 60_000} min on ${strip.date})"
            }
            val wrong = strip.starts.indices.firstOrNull { strip.starts[it] != expected.getOrNull(it) }
            expect(wrong == null && expected.size == count) {
                val i = wrong ?: count
                "the strip's steps are not those of ${s / 60_000} min of the selected day ${strip.date}: step ${i + 1} starts at " +
                    "${strip.starts.getOrNull(i)?.let {
                        clock(run, it)
                    } ?: "none"}, expected ${expected.getOrNull(i)?.let { clock(run, it) } ?: "none"}"
            }
        }

        // 155 `the time under the needle is {time}`: exactly, as instants on the selected day.
        r.step(155) {
            val read = read(run)
            val time = param<WallTime>(0)
            val needle = read.needleMs()
            val expected = read.instantOn(read.selectedDate(), time)
            expect(needle == expected) {
                "the time under the needle is ${clockS(run, needle)}, expected ${show(time)} on ${read.selectedDate()}"
            }
        }

        // 156 `the time tape's hour labels are {text}`: in order, separated by one space.
        r.step(156) {
            val expected = param<String>(0)
            val labels = read(run).hourLabels().joinToString(" ")
            expect(labels == expected) { "the time tape's hour labels are `$labels`, expected `$expected`" }
        }

        // 236 `the needle is on a step`: the time under the needle is exactly the start of one of the selected day's steps.
        r.step(236) {
            val read = read(run)
            val needle = read.needleMs()
            val strip = read.strip()
            expect(needle in strip.starts) {
                val i = strip.holding(needle)
                "the time under the needle is ${clockS(run, needle)}, which is no step's time" +
                    (i?.let { " (it lies in the step of ${clock(run, strip.starts[it])})" } ?: " of the selected day ${strip.date}")
            }
        }

        // 237 `the state badge is {state}`: the exposed state of `#sun-state`.
        r.step(237) {
            val expected = param<StateWord>(0).words
            val state = read(run).state(TestIds.SUN_STATE, SunshineSemantics.State)
            expect(state == expected) { "the state badge is $state, expected $expected" }
        }
    }

    private fun StepContext.holding(read: MapRead, strip: MapRead.Strip, time: WallTime): Int {
        val ms = read.instantOn(strip.date, time)
        return strip.holding(ms) ?: fail("${show(time)} is not within the selected day ${strip.date}")
    }

    // --- 157 to 160, 235: the position ------------------------------------------------------------

    private fun position(r: Registry) {
        // 157 `the position dot is fresh/old at {position}( {tolerance})`: shown there, with that exposed state.
        r.step(157) {
            val read = read(run)
            val expected = param<Position>(0)
            val dot = read.dotOrNull() ?: fail("`#position-dot` is not shown")
            val age = dot.state(SunshineSemantics.Age) ?: fail("`#position-dot` has no readable state `age` (STEPS.md 10.3)")
            val at = read.positionAt(dot.boundsPx.center)
            val zoom = read.camera().second
            // The default allows for the harness's measure only: ±0.0001°, or half a px where a px covers more.
            val halfPxDeg = 0.5 / read.density * 360.0 / Mercator.worldPt(zoom)
            val tol = if (has(1)) degrees(this, 1, CENTRE_DEG) else max(CENTRE_DEG, halfPxDeg)
            val dLat = abs(at.lat - expected.lat)
            val dLon = abs(Gestures.lonDiff(at.lon, expected.lon))
            expect(dLat <= tol + EPS && dLon <= tol + EPS) {
                "`#position-dot` is shown at ${Gestures.deg(at)}, expected ${Gestures.deg(expected)} (±${six(tol)}°)"
            }
            expect(age == alt(0)) { "`#position-dot` is $age, expected ${alt(0)}" }
        }

        // 158 `the accuracy circle has a radius of {distance}( {tolerance})`: `#position-accuracy` on the ground (EARTH-4); default ±10 %.
        r.step(158) {
            val read = read(run)
            val expected = param<Double>(0)
            val circle = run.find.oneOrNull(Target.Id(TestIds.POSITION_ACCURACY))?.takeIf { read.drawn(it) }
                ?: fail("`#position-accuracy` is not shown")
            val box = circle.boundsPx
            val radiusPt = (box.width + box.height) / 4.0 / read.density
            val zoom = read.camera().second
            val lat = read.positionAt(box.center).lat
            val radius = radiusPt * MapRead.metresPerPt(lat, zoom)
            val tol = if (has(1)) {
                val t = param<Tolerance>(1)
                when (t.unit) {
                    "%" -> expected * t.value / 100.0
                    "m" -> t.value
                    else -> fail("a tolerance of the accuracy circle is in % or m, not `${t.unit}`")
                }
            } else {
                expected * RADIUS_SHARE
            }
            expect(abs(radius - expected) <= tol + EPS) {
                "the accuracy circle has a radius of ${Gestures.fmt(radius)} m " +
                    "(${Gestures.fmt(radiusPt)} pt at map zoom ${Gestures.fmt(zoom)}), " +
                    "expected ${Gestures.fmt(expected)} m (±${Gestures.fmt(tol)} m)"
            }
        }

        // 159 `the location button is idle/waiting/ready`: by its exposed symbol and icon (POS-1, LOOK-4).
        r.step(159) {
            val read = read(run)
            val symbol = read.state(TestIds.LOCATION_BUTTON, SunshineSemantics.Symbol)
            val icon = read.state(TestIds.LOCATION_BUTTON, SunshineSemantics.Icon)
            val reduced = run.appCode { run.device.main.run { run.platform?.device?.reducedMotion() ?: false } }
            val (wantSymbol, wantIcon) = when (alt(0)) {
                "idle" -> SunshineValues.LOCATION_SEARCHING to SunshineValues.STEADY
                "waiting" -> SunshineValues.LOCATION_SEARCHING to if (reduced) SunshineValues.DIMMED else SunshineValues.PULSING
                else -> SunshineValues.MY_LOCATION to SunshineValues.STEADY
            }
            expect(symbol == wantSymbol && icon == wantIcon) {
                "the location button shows `$symbol`, $icon; ${alt(0)} is `$wantSymbol`, $wantIcon" +
                    if (alt(0) == "waiting") " (remove animations is ${if (reduced) "on" else "off"})" else ""
            }
        }

        // 160 `the location button's icon is pulsing/dimmed/steady`: its exposed state.
        r.step(160) {
            val icon = read(run).state(TestIds.LOCATION_BUTTON, SunshineSemantics.Icon)
            expect(icon == alt(0)) { "the location button's icon is $icon, expected ${alt(0)}" }
        }

        // 235 `the position dot shows no direction`: within 48 pt of the dot's centre the screen is as at the end of the last step 27.
        r.step(235) {
            val read = read(run)
            val reference =
                run.frames.reference ?: fail("no step 27 has reported a position in this scenario, so there is nothing to compare with")
            val before = reference.shot ?: fail(reference.why ?: "there is no shot of the end of step ${reference.stepIndex}")
            val then = reference.dotCentrePx!!
            val now = read.dotCentreOrNull() ?: fail("`#position-dot` is not shown")
            val shot = run.device.screen.shot()
            val r0 = DIRECTION_PT * read.density
            var n = 0
            var differ = 0
            var first: String? = null
            val reach = r0.toInt() + 1
            for (dy in -reach..reach) {
                for (dx in -reach..reach) {
                    if (hypot(dx + 0.0, dy + 0.0) > r0) continue
                    val xa = (then.x + dx).toInt()
                    val ya = (then.y + dy).toInt()
                    val xb = (now.x + dx).toInt()
                    val yb = (now.y + dy).toInt()
                    val inBefore = xa in 0 until before.width && ya in 0 until before.height
                    val inShot = xb in 0 until shot.width && yb in 0 until shot.height
                    if (!inBefore || !inShot) continue
                    n++
                    val a = before.getPixel(xa, ya) and 0xFFFFFF
                    val b = shot.getPixel(xb, yb) and 0xFFFFFF
                    if (!MapRead.near(a, b, MapRead.CHANNEL)) {
                        differ++
                        if (first == null) {
                            val px = Gestures.fmt(dx / read.density.toDouble())
                            val py = Gestures.fmt(dy / read.density.toDouble())
                            first = "($px, $py) pt from it is ${hex(b)}, was ${hex(a)}"
                        }
                    }
                }
            }
            if (n == 0) fail("no pixel within ${DIRECTION_PT.toInt()} pt of `#position-dot`'s centre is on the screen")
            expect(differ == 0) {
                "what is drawn within ${DIRECTION_PT.toInt()} pt of the position dot has changed since the end of step " +
                    "${reference.stepIndex}: " +
                    "$differ of $n pixels differ by more than ±${MapRead.CHANNEL} per channel, e.g. the pixel $first"
            }
        }
    }

    // --- 161, 162: the app -------------------------------------------------------------------------

    private fun app(r: Registry) {
        // 161 `the app does( not) keep the screen on`: while the activity is in front, its window carries FLAG_KEEP_SCREEN_ON
        // or one of its shown views keeps the screen on (CFG-2).
        r.step(161) {
            val process = device.process
            val activity = process.activity
            val keeps = process.running && process.inFront && activity != null && run.device.main.run {
                val window = activity.window
                window.attributes.flags and WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON != 0 ||
                    keepsOn(window.peekDecorView())
            }
            val want = !opt(0)
            expect(keeps == want) {
                if (want) {
                    "the app does not keep the screen on" + when {
                        !process.running -> " (it is not running)"
                        !process.inFront -> " (it is not in front)"
                        else -> ": its window has no FLAG_KEEP_SCREEN_ON and none of its views keeps the screen on"
                    }
                } else {
                    "the app keeps the screen on: its window in front carries FLAG_KEEP_SCREEN_ON, or one of its views keeps the screen on"
                }
            }
        }

        // 162 `the app is( not) in the foreground`: its activity is resumed (STEPS.md 4.8 on the JVM: as `JvmAppProcess` models it).
        r.step(162) {
            val process = device.process
            val inFront = process.running && process.inFront && process.activity != null
            val want = !opt(0)
            expect(inFront == want) {
                if (want) {
                    "the app is not in the foreground" + if (!process.running) " (it is not running)" else " (its activity is not in front)"
                } else {
                    "the app is in the foreground: its activity is in front"
                }
            }
        }
    }

    private fun keepsOn(view: View?): Boolean {
        if (view == null || !view.isShown) return false
        if (view.keepScreenOn) return true
        if (view is ViewGroup) for (i in 0 until view.childCount) if (keepsOn(view.getChildAt(i))) return true
        return false
    }

    // --- 238 to 240: the frames ----------------------------------------------------------------------

    private fun frames(r: Registry) {
        // 238 `the map has drawn no frame with another camera since the launch/return`.
        r.step(238) {
            val frames = run.world.hook.frames
            val word = alt(0)
            val since = if (word == "launch") {
                val launch = run.frames.lastLaunch() ?: fail("the app has not been launched in this scenario")
                launch.frameIndex
            } else {
                val back = run.frames.lastReturn() ?: fail("the map screen has not returned from a page in this scenario")
                back.frameIndex
            }
            val (centre, zoom) = read(run).camera()
            turned(run)?.let { fail(it) }
            val drawn = frames.drop(since)
            if (drawn.isEmpty()) fail("the map has drawn no frame since the $word")
            for ((i, f) in drawn.withIndex()) {
                sameCamera(f.camera, centre, zoom)?.let {
                    fail(
                        "frame ${i + 1} of the ${drawn.size} that the map has drawn since the $word (${atS(run, f.atMs)}) shows $it; " +
                            "the map shows ${Gestures.deg(centre)} at map zoom ${Gestures.fmt(zoom)} now"
                    )
                }
            }
        }

        // 239 `every map frame drawn since {instant} shows only sun, shade and unknown overlay pixels`.
        r.step(239) {
            if (device.kind != Device.Kind.JVM) throw NotYet("a shot after every frame of the map on the emulator (step 239)", "32")
            val from = instant(this, param<InstantSpec>(0))
            val verdicts = run.frames.verdicts.filter { it.frame.atMs >= from }
            if (verdicts.isEmpty()) fail("the map has drawn no frame since ${sPlus(run, from)}")
            verdicts.firstOrNull { it.failure != null }?.let {
                fail("in the frame drawn ${atS(run, it.frame.atMs)}, ${it.failure}")
            }
        }

        // 240 `the map shows only map tiles of zoom {zooms}, each drawn {n} pt wide( {tolerance})`: the last frame's tiles inside
        // the window.
        r.step(240) {
            val zooms = param<Set<Int>>(0)
            val width = param<Double>(1)
            val tol = if (has(2)) points(this, 2, SIZE_PT) else SIZE_PT
            val last = run.world.hook.frames.lastOrNull() ?: fail("the map has drawn no frame")
            val screen = device.screen
            val w = screen.widthPx / screen.density.toDouble()
            val h = screen.heightPx / screen.density.toDouble()
            val inside = last.tiles.filter { it.rightPt > 0 && it.leftPt < w && it.bottomPt > 0 && it.topPt < h }
            if (inside.isEmpty()) fail("the map's last frame (${atS(run, last.atMs)}) draws no map tile inside the window")
            val wrongZoom = inside.filter { it.key.z !in zooms }
            expect(wrongZoom.isEmpty()) {
                "the map draws ${wrongZoom.size} of its ${inside.size} map tiles with another tile zoom than ${zooms.sorted().joinToString(
                    " or "
                )}: " +
                    wrongZoom.take(3).joinToString(", ") { "${it.key.z}/${it.key.x}/${it.key.y}" }
            }
            val wrongWidth = inside.filter { abs((it.rightPt - it.leftPt) - width) > tol + EPS }
            expect(wrongWidth.isEmpty()) {
                "the map draws ${wrongWidth.size} of its ${inside.size} map tiles another width than " +
                    "${Gestures.fmt(width)} pt (±${Gestures.fmt(tol)} pt): " +
                    wrongWidth.take(3).joinToString(", ") {
                        "${it.key.z}/${it.key.x}/${it.key.y} is ${Gestures.fmt(it.rightPt - it.leftPt)} pt wide"
                    }
            }
        }
    }

    // --- 241, 242: computations ------------------------------------------------------------------------

    private fun computations(r: Registry) {
        // 241 `{count} {computation} has/have started( between {instant} and {instant})`: across launches, both ends included.
        r.step(241) {
            val count = param<Count>(0)
            val kind = when (param<ComputationWord>(1)) {
                ComputationWord.SUN_AND_SHADE -> ComputationKind.SUN_AND_SHADE
                ComputationWord.HORIZON -> ComputationKind.HORIZON
            }
            val range = if (has(2)) instant(this, param<InstantSpec>(2)) to instant(this, param<InstantSpec>(3)) else null
            val started = run.world.hook.computations.filter {
                it.started && it.computation.kind == kind && (range == null || it.atMs in range.first..range.second)
            }
            val name = if (kind == ComputationKind.SUN_AND_SHADE) "Sun & shade" else "horizon"
            expect(count.holds(started.size)) {
                "${started.size} $name computation${if (started.size == 1) " has" else "s have"} started" +
                    (range?.let { " between ${atS(run, it.first)} and ${atS(run, it.second)}" } ?: "") + ", expected $count"
            }
        }

        // 242 `no Sun & shade step has been computed twice`: within each launch, no step of a day without unknown cells started again
        // after a computation of it had ended (an abandoned one does not count).
        r.step(242) {
            for ((n, segment) in run.frames.computationSegments().withIndex()) {
                val sunAndShade = segment.filter { it.computation.kind == ComputationKind.SUN_AND_SHADE }
                val unknownDays = sunAndShade.filter { !it.started && it.computation.unknownCells }.map { it.computation.day }.toSet()
                val ended = HashMap<Pair<String?, Long?>, HarnessHook.ComputationEvent>()
                for (e in sunAndShade) {
                    val key = e.computation.day to e.computation.stepMs
                    if (e.computation.day in unknownDays) continue
                    if (!e.started) {
                        if (e.finished == true) ended[key] = e
                        continue
                    }
                    val before = ended[key] ?: continue
                    fail(
                        "the step ${e.computation.stepMs?.let { clock(run, it) } ?: "?"} of the day `${e.computation.day}` started again " +
                            "${atS(run, e.atMs)}, after a computation of it had ended ${atS(run, before.atMs)}" +
                            if (n > 0) " (launch ${n + 1} of the scenario)" else ""
                    )
                }
            }
        }
    }

    // --- shared ------------------------------------------------------------------------------------------

    /** A small allowance for doubles. */
    private const val EPS = 1e-9

    private const val NOTHING_COUNTED =
        "no pixel of the map is counted (STEPS.md 6.12): nothing of the map is drawn outside what 6.12 leaves out"

    private val reads = java.util.WeakHashMap<ScenarioRun, MapRead>()

    private fun read(run: ScenarioRun): MapRead = synchronized(reads) { reads.getOrPut(run) { MapRead(run) } }

    /** A tolerance in degrees (`(±n°)`), or [default]. */
    private fun degrees(c: StepContext, i: Int, default: Double): Double {
        if (!c.has(i)) return default
        val t = c.param<Tolerance>(i)
        if (t.unit != "°") c.fail("this tolerance is in degrees, `(±n°)`, not `${t.unit}`")
        return t.value
    }

    /** A tolerance without a unit (`(±n)`), or [default]. */
    private fun plain(c: StepContext, i: Int, default: Double): Double {
        if (!c.has(i)) return default
        val t = c.param<Tolerance>(i)
        if (t.unit.isNotEmpty()) c.fail("this tolerance has no unit, `(±n)`, not `${t.unit}`")
        return t.value
    }

    /** A tolerance in pt (`(±n pt)`), or [default]. */
    private fun points(c: StepContext, i: Int, default: Double): Double {
        if (!c.has(i)) return default
        val t = c.param<Tolerance>(i)
        if (t.unit != "pt") c.fail("this tolerance is in pt, `(±n pt)`, not `${t.unit}`")
        return t.value
    }

    /** Step 149's tolerance: in pt, or in % of [expected]; ±0.5 pt by default (3.8). */
    private fun lengthTolerance(c: StepContext, i: Int, expected: Double): Double {
        if (!c.has(i)) return SIZE_PT
        val t = c.param<Tolerance>(i)
        return when (t.unit) {
            "pt" -> t.value
            "%" -> expected * t.value / 100.0
            else -> c.fail("a tolerance of a length is in pt or %, not `${t.unit}`")
        }
    }

    /** The instant that [spec] names, in ms of S. */
    private fun instant(c: StepContext, spec: InstantSpec): Long =
        c.world.clock.resolve(spec, c.world.log) ?: c.fail("the request that ${c.step.text} names has not been sent")

    /** Null when [camera] shows [centre] (±0.0001° each way) at [zoom] (±0.01), else what it shows. */
    private fun sameCamera(camera: Camera, centre: Position, zoom: Double): String? {
        val dLat = abs(camera.center.lat - centre.lat)
        val dLon = abs(Gestures.lonDiff(camera.center.lon, centre.lon))
        if (dLat <= CENTRE_DEG + EPS && dLon <= CENTRE_DEG + EPS && abs(camera.zoom - zoom) <= ZOOM + EPS) return null
        return "the camera ${Gestures.deg(Position(camera.center.lat, camera.center.lon))} at map zoom ${Gestures.fmt(camera.zoom)}"
    }

    /**
     * Null when the app's camera is north-up and flat (VIEW-6): its type has no bearing, rotation or
     * tilt, or each such member is 0; else what turns it.
     */
    private fun turned(run: ScenarioRun): String? {
        val process = run.device.process
        val camera = run.appCode { run.device.main.run { process.app.graph.camera.camera.value } }
        for (f in Camera::class.java.declaredFields) {
            val name = f.name.lowercase()
            if (!TURNS.any { name.contains(it) }) continue
            f.isAccessible = true
            val v = (f.get(camera) as? Number)?.toDouble() ?: continue
            if (abs(v) > EPS) return "the map's camera has ${f.name} ${Gestures.fmt(v)}°, and the map is always north-up and flat (VIEW-6)"
        }
        return null
    }

    private val TURNS = listOf("bearing", "rotation", "tilt", "pitch", "heading")

    /**
     * Null when every tile of [frame] lies on the grid of a north-up, flat map at the frame's camera
     * around the crosshair now: a square 512·2^z / 2^tz pt wide at its column and row (±0.5 pt per edge).
     */
    private fun gridFault(run: ScenarioRun, frame: HarnessHook.Frame): String? {
        val read = read(run)
        val c = read.crosshair()
        val cx = c.x / read.density.toDouble()
        val cy = c.y / read.density.toDouble()
        val world = Mercator.worldPt(frame.camera.zoom)
        val x0 = Mercator.x(frame.camera.center.lon)
        val y0 = Mercator.y(frame.camera.center.lat)
        for (t in frame.tiles) {
            val n = (1L shl t.key.z).toDouble()
            var dx = (t.key.x / n - x0) * world
            dx -= Math.round(dx / world) * world
            val left = cx + dx
            val top = cy + (t.key.y / n - y0) * world
            val size = world / n
            val edges = listOf(t.leftPt - left, t.topPt - top, t.rightPt - (left + size), t.bottomPt - (top + size))
            if (edges.any { abs(it) > SIZE_PT + 1e-6 }) {
                return "the tile ${t.key.z}/${t.key.x}/${t.key.y} is drawn at [${Gestures.fmt(t.leftPt)}, ${Gestures.fmt(t.topPt)}, " +
                    "${Gestures.fmt(t.rightPt)}, ${Gestures.fmt(t.bottomPt)} pt], and a north-up, flat map at its camera draws it at " +
                    "[${Gestures.fmt(left)}, ${Gestures.fmt(top)}, ${Gestures.fmt(left + size)}, ${Gestures.fmt(top + size)} pt]"
            }
        }
        return null
    }

    /** An instant of S as messages name it: `at S + 1.5 s`. */
    private fun atS(run: ScenarioRun, ms: Long): String = "at ${sPlus(run, ms)}"

    /** An instant of S as `S + 1.5 s`, from the scenario's start. */
    private fun sPlus(run: ScenarioRun, ms: Long): String = "S + ${Gestures.fmt((ms - run.world.clock.startMs) / 1000.0)} s"

    /** An instant as a wall-clock time in the app's zone, `HH:mm`. */
    private fun clock(run: ScenarioRun, ms: Long): String = Instant.ofEpochMilli(ms).atZone(run.world.clock.appZone()).let {
        "%02d:%02d".format(java.util.Locale.ROOT, it.hour, it.minute)
    }

    /** An instant as a wall-clock time with seconds and offset in the app's zone. */
    private fun clockS(run: ScenarioRun, ms: Long): String = Instant.ofEpochMilli(ms).atZone(run.world.clock.appZone()).let {
        "%02d:%02d:%02d %s".format(java.util.Locale.ROOT, it.hour, it.minute, it.second, it.offset)
    }

    private fun show(t: WallTime): String = Gestures.show(t)

    /** A number as written, without trailing zeros or an exponent. */
    private fun num(v: Double): String = java.math.BigDecimal.valueOf(v).stripTrailingZeros().toPlainString().let {
        if (it == "-0") "0" else it
    }

    private fun ten(v: Double): String =
        java.math.BigDecimal(v).setScale(10, java.math.RoundingMode.HALF_UP).stripTrailingZeros().toPlainString()

    private fun six(v: Double): String =
        java.math.BigDecimal(v).setScale(6, java.math.RoundingMode.HALF_UP).stripTrailingZeros().toPlainString()
}
