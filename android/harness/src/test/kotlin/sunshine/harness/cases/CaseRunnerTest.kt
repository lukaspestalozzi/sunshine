package sunshine.harness.cases

import java.io.File
import java.util.concurrent.atomic.AtomicBoolean
import java.util.concurrent.atomic.AtomicInteger
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import sunshine.core.LatLon
import sunshine.core.TileDecoder
import sunshine.core.TileKey

/** The case runner (design D6.1): every approved case through the one table, its failures with their reasons (DX-5). */
class CaseRunnerTest {
    @get:Rule
    val temporary = TemporaryFolder()

    private val root = TestRoot.dir

    private fun assertNames(text: String?, vararg words: String) {
        assertTrue("no text", text != null)
        for (w in words) assertTrue("\"$text\" does not name $w", text!!.contains(w))
    }

    @Test
    fun everyApprovedCasePassesWithAResultThatHoldsItsExpectedValues() {
        val runner = CaseRunner(root, EchoCalc.calc())
        val failed = TestRoot.approved.map(runner::run).filterNot { it.passed }
        assertEquals(failed.joinToString("\n") { it.sentence() }, 0, failed.size)
    }

    @Test
    fun withoutItsCalculationEveryCaseFailsNamingItsKind() {
        // A table in which no kind has its calculation, as the stubs of kinds/ were before the core packages.
        val runner = CaseRunner(
            root,
            Calc(
                sunPosition = { _, _ -> throw NoCalculation(Kind.SUN_POSITION) },
                sunEvents = { _, _ -> throw NoCalculation(Kind.SUN_EVENTS) },
                daySteps = { _, _ -> throw NoCalculation(Kind.DAY_STEPS) },
                sunPeriods = { _, _ -> throw NoCalculation(Kind.SUN_PERIODS) },
                terrariumDecode = { _, _ -> throw NoCalculation(Kind.TERRARIUM_DECODE) },
                elevation = { _, _ -> throw NoCalculation(Kind.ELEVATION) },
                horizon = { _, _ -> throw NoCalculation(Kind.HORIZON) },
                heightBound = { _, _ -> throw NoCalculation(Kind.HEIGHT_BOUND) },
                pointState = { _, _ -> throw NoCalculation(Kind.POINT_STATE) },
                overlay = { _, _ -> throw NoCalculation(Kind.OVERLAY) },
                mapScale = { _, _ -> throw NoCalculation(Kind.MAP_SCALE) },
                wgs84ToLv95 = { _, _ -> throw NoCalculation(Kind.WGS84_TO_LV95) },
                lv95ToWgs84 = { _, _ -> throw NoCalculation(Kind.LV95_TO_WGS84) },
                coordinateText = { _, _ -> throw NoCalculation(Kind.COORDINATE_TEXT) },
                coordinateSearch = { _, _ -> throw NoCalculation(Kind.COORDINATE_SEARCH) },
                distance = { _, _ -> throw NoCalculation(Kind.DISTANCE) }
            )
        )
        for (name in TestRoot.approved) {
            val outcome = runner.run(name)
            val kind = CaseFile.read(File(root, "spec/cases/$name")).kind
            assertFalse(name, outcome.passed)
            assertEquals(name, "no calculation for kind ${kind.id}", outcome.message)
            assertEquals("$name failed: no calculation for kind ${kind.id}", outcome.sentence())
        }
    }

    @Test
    fun aWrongTimeFailsWithItsFourValues() {
        val runner = CaseRunner(
            root,
            Calc(sunEvents = { input, env ->
                val right = EchoCalc.calc().sunEvents(input, env)
                SunEventsResult(
                    right.civilDawnMs,
                    right.sunriseMs!! + 3 * 60_000L,
                    right.sunsetMs,
                    right.civilDuskMs,
                    right.dayLengthMs,
                    right.wholeDay
                )
            })
        )
        val outcome = runner.run("ref-8")
        assertFalse(outcome.passed)
        assertNull(outcome.message)
        assertEquals(listOf(ValueFailure("sunrise", "05:34 UTC+2", "05:37:00 UTC+2", 2.0)), outcome.values)
        assertNames(outcome.sentence(), "ref-8 failed", "sunrise: expected \"05:34 UTC+2\", actual \"05:37:00 UTC+2\", tolerance 2")
    }

    @Test
    fun aWindowHoldsTheShownMinuteWithinTheEventTolerance() {
        // ref-20: sunset between 00:03 and 00:08 UTC+2, event_minutes = 2: the shown minute may be 00:10, not 00:11.
        fun sunsetAt(offsetMs: Long) = CaseRunner(
            root,
            Calc(sunEvents = { input, env ->
                val right = EchoCalc.calc().sunEvents(input, env)
                val day = CaseTime.dayStart(input.date, input.zone)
                SunEventsResult(right.civilDawnMs, right.sunriseMs, day + offsetMs, right.civilDuskMs, right.dayLengthMs, right.wholeDay)
            })
        ).run("ref-20")
        val minute = 60_000L
        assertTrue(sunsetAt(10 * minute + 29_999).sentence(), sunsetAt(10 * minute + 29_999).passed)
        val late = sunsetAt(10 * minute + 30_000)
        assertEquals(listOf("sunset_between"), late.values.map { it.field })
        assertEquals(listOf("00:03 UTC+2", "00:08 UTC+2"), late.values[0].expected)
        assertEquals("00:10:30 UTC+2 (shown 00:11:00 UTC+2)", late.values[0].actual)
        // ref-20 also expects the sunset before the sunrise (01:12 to 01:17).
        val afterSunrise = sunsetAt(80 * minute)
        assertTrue(afterSunrise.values.map { it.field }.containsAll(listOf("sunset_between", "order")))
    }

    @Test
    fun aWrongListEntryIsNamedByItsIndex() {
        val runner = CaseRunner(root, Calc(terrariumDecode = { _, _ -> TerrariumDecodeResult(listOf(0.0, 568.0 + 1e-6, -0.5)) }))
        val outcome = runner.run("ref-25")
        assertEquals(listOf(ValueFailure("heights_m[1]", 568.0, 568.000001, "exact")), outcome.values)
        val short = CaseRunner(root, Calc(terrariumDecode = { _, _ -> TerrariumDecodeResult(listOf(0.0, 568.0)) })).run("ref-25")
        assertEquals(listOf("heights_m"), short.values.map { it.field })
    }

    @Test
    fun aSearchThatFindsNoCoordinatesFailsSayingSo() {
        val runner = CaseRunner(root, Calc(coordinateSearch = { input, _ -> CoordinateSearchResult(input.texts.map { null }) }))
        val outcome = runner.run("ref-78")
        assertEquals(listOf("positions[0]", "positions[1]"), outcome.values.map { it.field })
        assertNames(outcome.values[0].actual as String, "searched as a name")
        assertEquals(1e-5, outcome.values[0].tolerance)
    }

    @Test
    fun anOverlayWithoutACellAtTheCentreFails() {
        val runner = CaseRunner(
            root,
            Calc(overlay = { input, _ ->
                val c = input.centre
                OverlayResult(
                    listOf(
                        OverlayCell(
                            EchoCalc.state("sun"),
                            c.lat + 0.001,
                            c.lon,
                            c.lat + 0.002,
                            c.lon + 0.001,
                            LatLon(c.lat + 0.0015, c.lon),
                            true
                        )
                    )
                )
            })
        )
        val outcome = runner.run("ref-50-cell-sun")
        assertEquals(listOf(ValueFailure("centre_cell", "sun", "no cell contains the map centre", "exact")), outcome.values)
    }

    @Test
    fun aMalformedCaseFailsAsMalformed() {
        val folder = temporary.newFolder("bad-case")
        File(
            folder,
            "case.toml"
        ).writeText(File(root, "spec/cases/ref-1/case.toml").readText().replace("kind = \"sun-position\"", "kind = \"moon-position\""))
        val outcome = CaseRunner(root, EchoCalc.calc()).run(folder)
        assertEquals("bad-case", outcome.name)
        assertNames(outcome.message, "malformed", "moon-position")
        val empty = CaseRunner(root, EchoCalc.calc()).run(temporary.newFolder("no-case"))
        assertNames(empty.message, "malformed", "no case.toml")
    }

    @Test
    fun aCalculationThatThrowsFailsTheCase() {
        val outcome = CaseRunner(root, Calc(mapScale = { _, _ -> error("boom") })).run("ref-57")
        assertNames(outcome.message, "the calculation failed", "boom")
    }

    @Test
    fun aCalculationBeyondTheLimitIsCancelledAndFails() {
        val cancelled = AtomicBoolean(false)
        val runner = CaseRunner(
            root,
            Calc(mapScale = { _, env ->
                while (!env.cancel.cancelled()) Thread.sleep(5)
                cancelled.set(true)
                MapScaleResult(1.0)
            }),
            limitMs = 300
        )
        val outcome = runner.run("ref-57")
        assertNames(outcome.message, "did not end within")
        assertTrue("the calculation was not cancelled", cancelled.get())
    }

    @Test
    fun aTileThatTheCaseMayNotReadFailsIt() {
        val key = TileKey(12, 2137, 1445)
        val noTiles = CaseRunner(
            root,
            Calc(mapScale = { _, env ->
                env.tiles.answer(key)
                MapScaleResult(1.0)
            })
        ).run("ref-57")
        assertNames(noTiles.message, "read 1 tile(s)", "dem = []", "12/2137/1445")

        // ref-58-overlay reads T-INT-O; a tile of another set only fails it even if the calculation catches the refusal.
        val rows = PinnedTiles.readManifest(File(root, "spec/testdata/manifest.csv"))
        val other = rows.values.first { "T-INT-O" !in it.sets }.key
        val inside = rows.values.first { "T-INT-O" in it.sets && it.status == 200 }.key
        val decodes = AtomicInteger()
        val runner = CaseRunner(
            root,
            Calc(overlay = { input, env ->
                val pixels = (env.tiles.answer(inside) as CaseTileAnswer.Data).pixels()
                assertEquals(512 * 512, pixels!!.size)
                try {
                    env.tiles.answer(other)
                } catch (e: TileOutsideSets) {
                    // The calculation goes on without the tile; the runner fails the case all the same.
                }
                EchoCalc.calc().overlay(input, env)
            }),
            decoder = {
                TileDecoder {
                    decodes.incrementAndGet()
                    IntArray(512 * 512)
                }
            }
        )
        val outcome = runner.run("ref-58-overlay")
        assertNames(outcome.message, "read 1 tile(s) outside its sets T-INT-O", KindChecks.keyText(other))
        // The decoded tile is kept for the run: a second case decodes it no more.
        runner.run("ref-58-overlay")
        assertEquals(1, decodes.get())
    }
}
