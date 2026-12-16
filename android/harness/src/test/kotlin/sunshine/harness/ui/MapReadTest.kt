package sunshine.harness.ui

import androidx.compose.ui.geometry.Offset
import java.time.LocalDate
import java.time.ZoneId
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** The pure parts of the map's readings (package 13): blending, the classes of 6.12, the sun line's segment, the strip, EARTH-4. */
class MapReadTest {
    @Test
    fun blendingOverWhiteFollowsLook1AtTheDefaultOpacity() {
        // a·c + (1 − a)·255, rounded: the colours of STEPS.md 6.12 at 60 %.
        assertEquals(0x89A2C0, MapRead.blend(MapRead.SHADE, 0.6))
        assertEquals(0xEDF0F3, MapRead.blend(MapRead.FOG, 0.6))
        assertEquals(0xA3AAB1, MapRead.blend(MapRead.HATCH, 0.6))
        assertEquals(0xFFFFFF, MapRead.blend(MapRead.SHADE, 0.0))
        assertEquals(MapRead.SHADE, MapRead.blend(MapRead.SHADE, 1.0))
    }

    @Test
    fun nearIsWithinTheToleranceInEveryChannel() {
        assertTrue(MapRead.near(0x89A2C0, 0x89A2C0, 8))
        assertTrue(MapRead.near(0x91AAC8, 0x89A2C0, 8))
        assertFalse(MapRead.near(0x92A2C0, 0x89A2C0, 8))
        assertFalse(MapRead.near(0x89A2B7, 0x89A2C0, 8))
    }

    @Test
    fun aMixOfFogAndHatchIsUnknownAndNothingElseIs() {
        val p = MapRead.Palette(60)
        assertEquals(MapRead.OverlayClass.UNKNOWN, p.classOf(p.fog))
        assertEquals(MapRead.OverlayClass.UNKNOWN, p.classOf(p.hatch))
        // Halfway between Fog and Hatch over white, an antialiased stripe edge.
        assertEquals(MapRead.OverlayClass.UNKNOWN, p.classOf(0xC8CDD2))
        assertEquals(MapRead.OverlayClass.SUN, p.classOf(0xFFFFFF))
        assertEquals(MapRead.OverlayClass.SUN, p.classOf(0xF8F8F8))
        assertEquals(MapRead.OverlayClass.SHADE, p.classOf(0x89A2C0))
        // A smoothed edge between sun and shade is neither (OVL-5: cell edges are crisp).
        assertNull(p.classOf(MapRead.blend(MapRead.SHADE, 0.3)))
        // Fog drawn opaque (a blank tile) lies on the line between them: 6.12 classes it by its colour alone.
        assertEquals(MapRead.OverlayClass.UNKNOWN, p.classOf(MapRead.FOG))
        assertNull(p.classOf(0x000000))
    }

    @Test
    fun aMixIsCheckedChannelByChannelWithOneShare() {
        // Each channel alone fits some share, but no one share fits all three.
        assertFalse(MapRead.mixOf(0xFF0000, 0xFFFF00, 0x00FF00, 8))
        assertTrue(MapRead.mixOf(0x808000, 0xFF0000, 0x00FF00, 8))
        // Equal channels must be within the tolerance of their value.
        assertTrue(MapRead.mixOf(0x100810, 0x100000, 0x100010, 8))
        assertFalse(MapRead.mixOf(0x200810, 0x100000, 0x100010, 8))
    }

    @Test
    fun theSunLineIsASegmentFromTheCrosshairTowardsItsAzimuth() {
        val from = Offset(100f, 100f)
        val east = MapRead.lineEnd(from, 90.0, 50.0)
        assertEquals(150f, east.x, 1e-3f)
        assertEquals(100f, east.y, 1e-3f)
        val north = MapRead.lineEnd(from, 0.0, 50.0)
        assertEquals(100f, north.x, 1e-3f)
        assertEquals(50f, north.y, 1e-3f)
        assertEquals(5f, MapRead.distanceToSegment(Offset(120f, 105f), from, east), 1e-3f)
        assertEquals(5f, MapRead.distanceToSegment(Offset(155f, 100f), from, east), 1e-3f)
        assertEquals(5f, MapRead.distanceToSegment(Offset(95f, 100f), from, from), 1e-3f)
        val s = MapRead.Shape.Segment(from, east, 4f)
        assertTrue(s.covers(130f, 103f))
        assertFalse(s.covers(130f, 105f))
    }

    @Test
    fun theStripHoldsATimeInTheStepThatStartsAtOrBeforeIt() {
        val zone = ZoneId.of("Europe/Zurich")
        val start = LocalDate.of(2025, 12, 21).atStartOfDay(zone).toInstant().toEpochMilli()
        val starts = (0 until 144).map { start + it * 600_000L }
        val strip = MapRead.Strip.of(starts, starts.map { "sun" }, zone)
        assertEquals(LocalDate.of(2025, 12, 21), strip.date)
        assertEquals(start + 86_400_000L, strip.dayEndMs)
        assertEquals(0, strip.holding(start))
        assertEquals(0, strip.holding(start + 599_999))
        assertEquals(1, strip.holding(start + 600_000))
        assertEquals(143, strip.holding(start + 86_399_999))
        assertNull(strip.holding(start - 1))
        assertNull(strip.holding(start + 86_400_000L))
    }

    @Test
    fun aDayWithAClockChangeHas23Or25Hours() {
        val zone = ZoneId.of("Europe/Zurich")
        val spring = LocalDate.of(2025, 3, 30).atStartOfDay(zone).toInstant().toEpochMilli()
        assertEquals(spring + 23 * 3_600_000L, MapRead.Strip.of(listOf(spring), listOf("night"), zone).dayEndMs)
        val autumn = LocalDate.of(2025, 10, 26).atStartOfDay(zone).toInstant().toEpochMilli()
        assertEquals(autumn + 25 * 3_600_000L, MapRead.Strip.of(listOf(autumn), listOf("night"), zone).dayEndMs)
    }

    @Test
    fun earth4GivesTheGroundOfAPtAndTheTileZoom() {
        // At the equator and map zoom 0 one pt covers 2πR / 512.
        assertEquals(2 * Math.PI * 6_371_000.0 / 512, MapRead.metresPerPt(0.0, 0.0), 1e-6)
        assertEquals(MapRead.metresPerPt(0.0, 0.0) / 4096 / 2, MapRead.metresPerPt(60.0, 12.0), 1e-9)
        assertEquals(13, MapRead.tileZoom(12.0))
        assertEquals(13, MapRead.tileZoom(12.4))
        assertEquals(14, MapRead.tileZoom(12.5))
        assertEquals(17, MapRead.tileZoom(16.5))
        assertEquals(17, MapRead.tileZoom(17.0))
        assertEquals(6, MapRead.tileZoom(5.0))
    }

    @Test
    fun coloursAreNamedAsHex() {
        assertEquals("#89A2C0", MapRead.hex(0xFF89A2C0.toInt()))
        assertEquals("#000000", MapRead.hex(0))
    }
}
