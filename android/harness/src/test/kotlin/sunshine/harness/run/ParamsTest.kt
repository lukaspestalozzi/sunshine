package sunshine.harness.run

import java.time.LocalDate
import java.time.LocalTime
import java.time.ZoneId
import java.time.ZoneOffset
import org.junit.Assert.assertEquals
import org.junit.Assert.assertThrows
import org.junit.Test
import sunshine.harness.geo.Position
import sunshine.harness.geo.TileKeyH

/** The parameter types of STEPS.md 3.2 to 3.7, with the examples that section 3 gives. */
class ParamsTest {
    private val map = "tile.opentopomap.org"
    private val elevation = "tiles.mapterhorn.com"
    private val search = "photon.komoot.io"

    private fun bad(block: () -> Unit) {
        assertThrows(Params.BadParameter::class.java) { block() }
    }

    @Test
    fun textAndTarget() {
        assertEquals("Sunshine 10:09–14:51", Params.text("`Sunshine 10:09–14:51`"))
        assertEquals(" two  spaces ", Params.text("` two  spaces `"))
        bad { Params.text("no backticks") }
        bad { Params.text("`a` and `b`") }
        assertEquals(Target.Id("now-button"), Params.target("`#now-button`"))
        assertEquals(Target.Id("search-result-2-title"), Params.target("`#search-result-2-title`"))
        assertEquals(Target.Text("Later"), Params.target("`Later`"))
    }

    @Test
    fun numbersDistancesAnglesDurations() {
        assertEquals(12.0, Params.number("12"), 0.0)
        assertEquals(0.25, Params.number("0.25"), 0.0)
        assertEquals(-1.0, Params.number("-1.0"), 0.0)
        assertEquals(-1.0, Params.number("−1.0"), 0.0)
        bad { Params.number("1,5") }
        bad { Params.number(".5") }
        assertEquals(12, Params.whole("12"))
        bad { Params.whole("12.4") }
        assertEquals(5100.0, Params.metres("5.1 km"), 1e-9)
        assertEquals(500.0, Params.metres("500 m"), 0.0)
        bad { Params.metres("500m") }
        assertEquals(30.0, Params.angle("30°"), 0.0)
        assertEquals(-1.0, Params.angle("-1.0°"), 0.0)
        bad { Params.angle("30 °") }
        assertEquals(300L, Params.durationMs("300 ms"))
        assertEquals(86_400_000L, Params.durationMs("1 day"))
        assertEquals(31 * 86_400_000L, Params.durationMs("31 days"))
        assertEquals(1_500L, Params.durationMs("1.5 s"))
        assertEquals(90_000L, Params.durationMs("1.5 min"))
        bad { Params.durationMs("0.5 ms") }
        bad { Params.durationMs("3 sec") }
    }

    @Test
    fun datesTimesAndInstants() {
        assertEquals(LocalDate.of(2025, 12, 21), Params.date("2025-12-21"))
        bad { Params.date("2025-02-30") }
        bad { Params.date("21.12.2025") }
        assertEquals(WallTime(LocalTime.of(14, 51), null, false), Params.time("14:51"))
        assertEquals(WallTime(LocalTime.of(14, 51, 5), null, true), Params.time("14:51:05"))
        assertEquals(WallTime(LocalTime.of(2, 30), ZoneOffset.ofHours(1), false), Params.time("02:30 UTC+1"))
        assertEquals(WallTime(LocalTime.of(2, 30), ZoneOffset.ofHours(-5), false), Params.time("02:30 UTC-5"))
        assertEquals(WallTime(LocalTime.of(2, 30), ZoneOffset.ofHoursMinutes(5, 30), false), Params.time("02:30 UTC+5:30"))
        assertEquals(WallTime(LocalTime.of(2, 30), ZoneOffset.UTC, false), Params.time("02:30 UTC"))
        bad { Params.time("24:00") }
        bad { Params.time("2:30") }
        assertEquals(LocalTime.of(2, 30), Params.clock("02:30"))
        bad { Params.clock("02:30:00") }
        assertEquals(DateTime(LocalDate.of(2025, 3, 9), WallTime(LocalTime.NOON, null, false)), Params.dateTime("2025-03-09 12:00"))
        assertEquals(InstantSpec.Elapsed(3_000), Params.instant("3 s"))
        assertEquals(InstantSpec.Elapsed(500), Params.instant("0.5 s"))
        assertEquals(
            InstantSpec.At(DateTime(LocalDate.of(2025, 12, 21), WallTime(LocalTime.of(15, 0), null, false))),
            Params.instant("2025-12-21 15:00")
        )
        assertEquals(
            InstantSpec.After(100, RequestRef(true, RequestKind.ForSearch("eig"))),
            Params.instant("0.1 s after the first request for the search `eig`")
        )
        assertEquals(ZoneId.of("America/New_York"), Params.zone("`America/New_York`"))
        bad { Params.zone("`Mars/Olympus`") }
    }

    @Test
    fun serversKeysZoomsSetsColoursTolerances() {
        assertEquals(elevation, Params.server("`tiles.mapterhorn.com`"))
        bad { Params.server("`example.org`") }
        assertEquals(TileKeyH(12, 2137, 1445), Params.key("`12/2137/1445`"))
        bad { Params.key("`2/4/0`") }
        assertEquals(setOf(12), Params.zooms("12"))
        assertEquals(setOf(13, 14), Params.zooms("13 and 14"))
        assertEquals(setOf(10, 11, 12, 13, 14), Params.zooms("10 to 14"))
        assertEquals(listOf("T-INT", "T-INT-O"), Params.sets("`T-INT` and `T-INT-O`"))
        assertEquals(0x89A2C0, Params.colour("#89A2C0"))
        bad { Params.colour("#89a2c0") }
        assertEquals(Tolerance(0.0001, "°"), Params.tolerance("(±0.0001°)"))
        assertEquals(Tolerance(0.01, ""), Params.tolerance("(±0.01)"))
        assertEquals(Tolerance(10.0, "%"), Params.tolerance("(±10 %)"))
        assertEquals(Tolerance(2.0, "per channel"), Params.tolerance("(±2 per channel)"))
        assertEquals(Tolerance(1.0, "pt"), Params.tolerance("(±1 pt)"))
        bad { Params.tolerance("(±1 km)") }
    }

    @Test
    fun listsSplitOutsideBackticksOnly() {
        assertEquals(listOf("Earlier", "Later"), Params.textList("`Earlier` and `Later`"))
        assertEquals(listOf("a, b", "c and d", "e"), Params.textList("`a, b`, `c and d` and `e`"))
        assertEquals(listOf(Target.Id("now-button"), Target.Text("Later")), Params.targetList("`#now-button`, `Later`"))
    }

    @Test
    fun positionsAndPoints() {
        assertEquals(Position(46.6863, 7.8632), Params.position("46.6863° N, 7.8632° E"))
        assertEquals(Position(-33.9, -70.5), Params.position("33.9° S, 70.5° W"))
        val interlaken = Params.position("Interlaken")
        assertEquals(46.6863, interlaken.lat, 0.0)
        assertEquals(7.8632, interlaken.lon, 0.0)
        val overview = Params.position("the Alps overview")
        assertEquals(46.8182, overview.lat, 0.0)
        assertEquals(8.2275, overview.lon, 0.0)
        assertEquals(46.0519, Params.position("Viganella church").lat, 0.0)
        bad { Params.position("Zermatt") }
        bad { Params.position("91° N, 7° E") }
        assertEquals(PointSpec.FromCrosshair(0.0, 0.0), Params.point("the crosshair"))
        assertEquals(PointSpec.FromCrosshair(100.0, 0.0), Params.point("100 pt right of the crosshair"))
        assertEquals(PointSpec.FromCrosshair(-20.0, 0.0), Params.point("20 pt left of the crosshair"))
        assertEquals(PointSpec.FromCrosshair(0.0, -30.0), Params.point("30 pt above the crosshair"))
        assertEquals(PointSpec.FromCrosshair(0.0, 30.0), Params.point("30 pt below the crosshair"))
        assertEquals(PointSpec.FromCrosshair(10.0, -5.0), Params.point("(10, -5) pt from the crosshair"))
        assertEquals(PointSpec.MapPosition(interlaken), Params.point("the map position Interlaken"))
        assertEquals(PointSpec.TapeAt(WallTime(LocalTime.of(15, 0), null, false)), Params.point("the time tape at 15:00"))
        assertEquals(PointSpec.FromNeedle(-40.0), Params.point("40 pt left of the time tape's needle"))
        assertEquals(PointSpec.CentreOf(Target.Id("crosshair")), Params.point("the centre of `#crosshair`"))
        bad { Params.point("the middle of the map") }
    }

    @Test
    fun requestsKindsAndOneRequest() {
        assertEquals(RequestsSpec.EveryTo(search), Params.requests("every request to `photon.komoot.io`"))
        assertEquals(RequestsSpec.NextTo(1, map), Params.requests("the next request to `tile.opentopomap.org`"))
        assertEquals(RequestsSpec.NextTo(3, map), Params.requests("the next 3 requests to `tile.opentopomap.org`"))
        assertEquals(RequestsSpec.EveryTile(map, null), Params.requests("every map tile"))
        assertEquals(RequestsSpec.EveryTile(elevation, setOf(14)), Params.requests("every elevation tile of zoom 14"))
        assertEquals(RequestsSpec.Tile(map, TileKeyH(12, 2137, 1445)), Params.requests("the map tile `12/2137/1445`"))
        assertEquals(RequestsSpec.EverySearch, Params.requests("every search"))
        assertEquals(RequestsSpec.SearchFor("eig"), Params.requests("the search for `eig`"))
        bad { Params.requests("every tile") }
        assertEquals(RequestKind.ToServer(search), Params.requestKind("request to `photon.komoot.io`"))
        assertEquals(RequestKind.ToServer(search), Params.requestKind("requests to `photon.komoot.io`"))
        assertEquals(RequestKind.Tiles(map, null), Params.requestKind("map tile requests"))
        assertEquals(RequestKind.Tiles(elevation, setOf(13, 14)), Params.requestKind("elevation tile requests of zoom 13 and 14"))
        assertEquals(RequestKind.Searches, Params.requestKind("search request"))
        assertEquals(
            RequestKind.ForTile(elevation, TileKeyH(12, 2137, 1445)),
            Params.requestKind("requests for the elevation tile `12/2137/1445`")
        )
        assertEquals(RequestKind.ForSearch("eig"), Params.requestKind("request for the search `eig`"))
        assertEquals(RequestKind.DifferentTiles(map, setOf(12)), Params.requestKind("different map tiles of zoom 12"))
        assertEquals(RequestRef(false, RequestKind.ToServer(map)), Params.request("the last request to `tile.opentopomap.org`"))
        assertEquals(
            RequestRef(true, RequestKind.ForTile(map, TileKeyH(12, 2137, 1445))),
            Params.request("the first request for the map tile `12/2137/1445`")
        )
        bad { Params.request("a request to `tile.opentopomap.org`") }
    }

    @Test
    fun enumerations() {
        assertEquals(Count(Count.Kind.EXACTLY, 0), Params.count("no"))
        assertEquals(Count(Count.Kind.AT_MOST, 4), Params.count("at most 4"))
        assertEquals(Count(Count.Kind.AT_LEAST, 1), Params.count("at least 1"))
        bad { Params.count("about 4") }
        assertEquals(Accuracy(20.0), Params.accuracy("with an accuracy of 20 m"))
        assertEquals(Accuracy(null), Params.accuracy("without an accuracy"))
        assertEquals(Insets(24.0, 0.0, 0.0, 48.0), Params.insets("T 24 pt and R 48 pt"))
        bad { Params.insets("T 24 pt and T 10 pt") }
        assertEquals(Defect.UnreadableBody, Params.defect("an unreadable body"))
        assertEquals(Defect.UndecodableFile, Params.defect("an undecodable file"))
        assertEquals(Defect.ImageOfSize(256, 256), Params.defect("an image of 256 × 256 px"))
        assertEquals(Defect.PixelOf(9000.0), Params.defect("a pixel of 9 km"))
        assertEquals(TextTolerance(TextTolerance.Kind.TIME_MIN, 2.0), Params.textTolerance("with each time ±2 min"))
        assertEquals(TextTolerance(TextTolerance.Kind.NUMBER, 1.0), Params.textTolerance("with each number ±1"))
        assertEquals(TextTolerance(TextTolerance.Kind.NUMBER_PERCENT, 5.0), Params.textTolerance("with each number ±5 % of its value"))
        assertEquals(ComputationWord.SUN_AND_SHADE, Params.computation("Sun & shade computations"))
        assertEquals(ComputationWord.HORIZON, Params.computation("horizon computation"))
        assertEquals(RegionState.Complete(2 * 86_400_000L), Params.regionState("complete, downloaded 2 days ago"))
        assertEquals(RegionState.Incomplete(40), Params.regionState("incomplete at 40 %"))
        bad { Params.regionState("incomplete at 100 %") }
    }
}
