package sunshine.harness.cases

import java.io.File
import kotlin.math.tan
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotSame
import org.junit.Assert.assertSame
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Test
import sunshine.core.LatLon
import sunshine.core.TileDecoder
import sunshine.core.TileKey

/** The terrain of a case: the pinned sets, the synthetic terrain of README 2.5, the sampled and recorded tiles of 3.6. */
class CaseTerrainTest {
    private val anchor = LatLon(46.6863, 7.8632)
    private val metresPerDegreeNorth = 111_194.93

    /** The position [d] m from the anchor at bearing [theta], on the sphere of EARTH-3 (the direct problem). */
    private fun at(d: Double, theta: Double): LatLon {
        val r = 6_371_000.0
        val delta = d / r
        val t = Math.toRadians(theta)
        val p1 = Math.toRadians(anchor.lat)
        val l1 = Math.toRadians(anchor.lon)
        val p2 = Math.asin(Math.sin(p1) * Math.cos(delta) + Math.cos(p1) * Math.sin(delta) * Math.cos(t))
        val l2 = l1 + Math.atan2(Math.sin(t) * Math.sin(delta) * Math.cos(p1), Math.cos(delta) - Math.sin(p1) * Math.sin(p2))
        return LatLon(Math.toDegrees(p2), Math.toDegrees(l2))
    }

    private val terrain = SyntheticTerrain(
        groundM = 600.0,
        plainM = 500.0,
        sectors = listOf(
            Sector(100.0, 2_000.0, 80.0, 100.0, SectorHeight.Absolute(1_500.0)),
            Sector(100.0, 5_000.0, 90.0, 120.0, SectorHeight.AboveEye(250.0)),
            Sector(1_000.0, 3_000.0, 350.0, 10.0, SectorHeight.Elevation(10.0))
        ),
        bands = listOf(Band(-3_000.0, -1_000.0, 900.0)),
        missing = listOf(Missing(0.0, 5_000.0, 200.0, 220.0))
    )
    private val ground = SyntheticGround(terrain, anchor)

    @Test
    fun theAnchorsGroundEndsAtOneMetre() {
        assertEquals(600.0, ground.heightAt(anchor), 0.0)
        assertEquals(600.0, ground.heightAt(at(0.999, 45.0)), 0.0)
        assertEquals(500.0, ground.heightAt(at(1.001, 45.0)), 0.0)
    }

    @Test
    fun theFirstSectorThatHoldsThePositionGivesItsHeight() {
        assertEquals(1_500.0, ground.heightAt(at(1_000.0, 90.0)), 0.0)
        // Both bounds of the azimuths are included; the distance's upper bound is not.
        assertEquals(1_500.0, ground.heightAt(at(1_000.0, 80.0 + 1e-6)), 0.0)
        assertEquals(850.0, ground.heightAt(at(1_000.0, 110.0)), 0.0)
        assertEquals(850.0, ground.heightAt(at(2_000.0 + 1e-6, 95.0)), 0.0)
        assertEquals(500.0, ground.heightAt(at(99.9, 90.0)), 0.0)
    }

    @Test
    fun aSectorByElevationStandsForTheHeightThatAppearsAtThatAngle() {
        val d = 2_000.0
        val expected = 600.0 + d * tan(Math.toRadians(10.0)) + d * d * (1 - 0.13) / (2 * 6_371_000.0)
        // Through north: from 350° clockwise to 10°.
        assertEquals(expected, ground.heightAt(at(d, 0.0)), 0.01)
        assertEquals(expected, ground.heightAt(at(d, 355.0)), 0.01)
        assertEquals(500.0, ground.heightAt(at(d, 15.0)), 0.0)
    }

    @Test
    fun aBandHoldsEveryLongitudeAndMissingHeightsComeFirst() {
        val south = LatLon(anchor.lat - 2_000.0 / metresPerDegreeNorth, anchor.lon + 0.5)
        assertEquals(900.0, ground.heightAt(south), 0.0)
        assertTrue(ground.heightAt(at(1_000.0, 210.0)).isNaN())
        assertTrue(ground.heightAt(at(0.5, 210.0)).isNaN())
    }

    @Test
    fun azimuthsRunClockwiseWithBothEndsIncluded() {
        assertTrue(SyntheticGround.within(0.0, 350.0, 10.0))
        assertTrue(SyntheticGround.within(350.0, 350.0, 10.0))
        assertTrue(SyntheticGround.within(10.0, 350.0, 10.0))
        assertTrue(!SyntheticGround.within(180.0, 350.0, 10.0))
        assertTrue(SyntheticGround.within(123.0, 0.0, 360.0))
        assertTrue(SyntheticGround.within(-10.0, 340.0, 355.0))
        assertEquals(90.0, SyntheticGround.bearingDeg(anchor, at(1_000.0, 90.0)), 1e-6)
        assertEquals(1_000.0, SyntheticGround.distanceM(anchor, at(1_000.0, 33.0)), 1e-6)
    }

    @Test
    fun aCaseWithoutTilesRefusesEveryTileAndRecordsIt() {
        val tiles = CaseTiles.None()
        val key = TileKey(12, 2137, 1445)
        assertThrows(TileOutsideSets::class.java) { tiles.answer(key) }
        assertEquals(setOf(key), tiles.reads)
        assertEquals(setOf(key), tiles.outside)
    }

    @Test
    fun recordedTilesAreZeroMetresEverywhere() {
        val tiles = CaseTiles.Recorded()
        val keys = listOf(TileKey(12, 1, 2), TileKey(12, 1, 3))
        val answers = tiles.load(keys, { _, data -> data.pixels()!! }, null)
        for (px in answers.values) {
            assertEquals(512 * 512, px!!.size)
            assertTrue(px.all { it == 0xFF800000.toInt() })
        }
        assertEquals(keys.toSet(), tiles.reads)
        assertEquals(emptySet<TileKey>(), tiles.outside)
    }

    @Test
    fun sampledTilesHoldTheirSamplesAndTheSentinelElsewhere() {
        val key = TileKey(12, 2137, 1445)
        val tiles = CaseTiles.Sampled(listOf(Sample(key, 237, 454, 0x823800), Sample(key, 238, 455, 0x7FFF80)))
        val px = (tiles.answer(key) as CaseTileAnswer.Data).pixels()!!
        assertEquals(0xFF823800.toInt(), px[454 * 512 + 237])
        assertEquals(0xFF7FFF80.toInt(), px[455 * 512 + 238])
        assertEquals(0xFFBC1780.toInt(), px[0])
        assertEquals(512 * 512 - 2, px.count { it == 0xFFBC1780.toInt() })
        // Each read gets its own copy.
        px[0] = 0
        assertEquals(0xFFBC1780.toInt(), (tiles.answer(key) as CaseTileAnswer.Data).pixels()!![0])
        assertThrows(TileOutsideSets::class.java) { tiles.answer(TileKey(12, 2137, 1446)) }
    }

    @Test
    fun thePinnedSetsServeTheirFilesUnchangedAndRefuseOthers() {
        val root = TestRoot.dir
        val rows = PinnedTiles.readManifest(File(root, "spec/testdata/manifest.csv"))
        assertEquals(1057, rows.size)
        val pinned = PinnedTiles(root, TileDecoder { IntArray(512 * 512) { 7 } }, cacheTiles = 2)
        assertTrue(
            pinned.setNames.containsAll(
                listOf("T-ELE", "T-INT", "T-INT-O", "T-LAU", "T-LAU-O", "T-BRI", "T-VIC", "T-RAT", "T-RJU", "T-VIG")
            )
        )
        assertThrows(Malformed::class.java) { pinned.forSets(listOf("T-NONE")) }
        val tiles = pinned.forSets(listOf("T-INT"))
        val inside = rows.values.first { "T-INT" in it.sets }.key
        val data = tiles.answer(inside) as CaseTileAnswer.Data
        assertArrayEquals(pinned.file(inside).readBytes(), data.bytes)
        val first = data.pixels()!!
        val second = data.pixels()!!
        assertNotSame(first, second)
        assertArrayEquals(first, second)
        val outside = rows.values.first { "T-INT" !in it.sets }.key
        val refusal = assertThrows(TileOutsideSets::class.java) { tiles.answer(outside) }
        assertTrue(refusal.message!!, refusal.message!!.contains("outside the sets T-INT"))
        assertThrows(TileOutsideSets::class.java) { tiles.answer(TileKey(3, 0, 0)) }
        assertEquals(setOf(outside, TileKey(3, 0, 0)), tiles.outside)
        assertSame(CaseTileAnswer.NotPublished, CaseTileAnswer.NotPublished)
    }
}
