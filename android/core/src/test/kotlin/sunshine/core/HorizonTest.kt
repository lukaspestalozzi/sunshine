package sunshine.core

import java.util.concurrent.CancellationException
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.atan
import kotlin.math.atan2
import kotlin.math.cos
import kotlin.math.exp
import kotlin.math.max
import kotlin.math.sin
import kotlin.math.sinh
import kotlin.math.sqrt
import kotlin.math.tan
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Test

/** TERR-4 and TERR-5: the horizon's definition, its bounds, its grid, the height bound and the trace's steps. */
class HorizonTest {
    private val never = Cancel { false }
    private val c = (1 - 0.13) / (2 * 6_371_000.0)

    /** The angle in degrees at which terrain [rise] m above the eye at [d] m stands (TERR-4, EARTH-3). */
    private fun angle(rise: Double, d: Double) = Math.toDegrees(atan((rise - c * d * d) / d))

    /**
     * Terrain whose height at a position is a function of the great-circle distance and initial
     * bearing from [observer] (as a case's synthetic terrain, README 2.5), computed here
     * independently of the app's code; NaN is missing data. It counts the heights read.
     */
    private class FunctionTerrain(val observer: LatLon, val f: (Double, Double) -> Double) : Terrain {
        var reads = 0L
        var prepares = 0
        var onPrepare: () -> Unit = {}

        /** Where set, the heights at a zoom other than 14 by zoom, distance and bearing (the zooms' data differ). */
        var byZoom: ((Int, Double, Double) -> Double)? = null

        override fun prepare(keys: Collection<TileKey>, cancel: Cancel) {
            prepares++
            onPrepare()
        }

        override fun height(p: LatLon, demZoom: Int): Double = at(p)

        override fun heightAtPixel(x: Double, y: Double, demZoom: Int): Double {
            val n = 512.0 * (1 shl demZoom)
            if (y < -0.5 || y > n - 0.5) return Double.NaN
            val lon = (x + 0.5) / n * 360.0 - 180.0
            val lat = Math.toDegrees(atan(sinh(PI * (1 - 2 * (y + 0.5) / n))))
            val zoomed = byZoom
            if (zoomed != null && demZoom != 14) return at(LatLon(lat, lon)) { d, t -> zoomed(demZoom, d, t) }
            return at(LatLon(lat, lon))
        }

        override fun tilesRead(): Set<TileKey> = emptySet()

        fun at(p: LatLon, g: (Double, Double) -> Double = f): Double {
            reads++
            val p1 = Math.toRadians(observer.lat)
            val p2 = Math.toRadians(p.lat)
            val dl = Math.toRadians(p.lon - observer.lon)
            val h = sin((p2 - p1) / 2).let { it * it } + cos(p1) * cos(p2) * sin(dl / 2).let { it * it }
            val d = 2 * 6_371_000.0 * atan2(sqrt(h), sqrt(1 - h))
            val theta = Math.toDegrees(atan2(sin(dl) * cos(p2), cos(p1) * sin(p2) - sin(p1) * cos(p2) * cos(dl))).mod(360.0)
            return g(d, theta)
        }
    }

    private fun at(azimuthDeg: Double) = HorizonOptions(intArrayOf((azimuthDeg / 0.25).toInt()))

    private val interlaken = LatLon(46.6863, 7.8632)

    @Test
    fun aRidgeIsSeenWithCurvatureAndRefraction() {
        // As ref-43: a ridge 1000 m above the eye from 5 km, at 60° N.
        val observer = LatLon(60.0, 7.8632)
        val terrain = FunctionTerrain(observer) { d, t -> if (d >= 5000 && d < 5100 && t in 170.0..190.0) 1500.0 else 500.0 }
        val h = traceHorizon(terrain, observer, at(180.0), never)!!
        assertEquals(angle(1000.0, 5000.0), h.lowerAt(180.0), 0.005)
        assertTrue(h.completeAt(180.0))
        assertEquals(500.0, h.eyeM, 0.0)
        // As ref-44: a peak 4000 m above the eye at 100 km.
        val far = FunctionTerrain(interlaken) { d, t -> if (d >= 100_000 && d < 100_100 && t in 80.0..100.0) 4500.0 else 500.0 }
        assertEquals(angle(4000.0, 100_000.0), traceHorizon(far, interlaken, at(90.0), never)!!.lowerAt(90.0), 0.005)
    }

    @Test
    fun eachBandIsReadUpToItsEdge() {
        // TERR-4's zoom 12 reaches 6 km: a slope that rises ever steeper up to there, seen at zoom 12,
        // stands highest at 6 km itself; zoom 11 beyond holds only the plain.
        val terrain = FunctionTerrain(interlaken) { d, _ -> if (d < 1) 500.0 else 500.0 + 1e-4 * d * d }
        terrain.byZoom = { zoom, d, _ -> if (zoom == 12) 500.0 + 1e-4 * d * d else 500.0 }
        val h = traceHorizon(terrain, interlaken, HorizonOptions(intArrayOf(0, 300, 777, 1100)), never)!!
        for (a in listOf(0.0, 75.0, 194.25, 275.0)) assertEquals("at $a°", angle(3600.0, 6000.0), h.lowerAt(a), 1e-4)
    }

    @Test
    fun flatTerrainIsSeenFromTheGroundAt0Degrees() {
        // As ref-45 and ref-46: the eye is the ground itself; the first sample lies 5 m away.
        val terrain = FunctionTerrain(interlaken) { _, _ -> 500.0 }
        val h = traceHorizon(terrain, interlaken, HorizonOptions(intArrayOf(0, 360, 720, 1080, 1439)), never)!!
        for (a in listOf(0.0, 90.0, 180.0, 270.0, 359.75)) {
            assertEquals(angle(0.0, 5.0), h.lowerAt(a), 1e-6)
            assertTrue(h.completeAt(a))
        }
        assertEquals(500.0, h.eyeM, 0.0)
        // Azimuths that were not traced are not known.
        assertTrue(h.lowerAt(45.0).isNaN())
        assertFalse(h.completeAt(45.0))
        assertFalse(h.complete)
    }

    @Test
    fun aHorizonFarBelowZeroReachesOut150Km() {
        // As ref-56: from ground at 4810.3 m over a plain at −1000 m.
        val terrain = FunctionTerrain(interlaken) { d, _ -> if (d < 1) 4810.3 else -1000.0 }
        val h = traceHorizon(terrain, interlaken, at(90.0), never)!!
        assertEquals(angle(-5810.3, 150_000.0), h.lowerAt(90.0), 0.001)
    }

    @Test
    fun aGapGivesAnUpperBoundFromTheHeightBound() {
        // As ref-48: a 2° slope, data missing from 20 to 25 km; H = 4810 m.
        val eye = 498.3
        val slope = { d: Double -> eye + d * tan(Math.toRadians(2.0)) + c * d * d }
        val gap = { d: Double, t: Double -> d >= 20_000 && d < 25_000 && t in 80.0..100.0 }
        val terrain = FunctionTerrain(interlaken) { d, t ->
            when {
                gap(d, t) -> Double.NaN
                d < 1 -> eye
                d >= 5000 && d < 10_000 && t in 80.0..100.0 -> slope(d)
                else -> eye
            }
        }
        val h = traceHorizon(terrain, interlaken, at(90.0), never)!!
        assertFalse(h.completeAt(90.0))
        assertEquals(2.0, h.lowerAt(90.0), 0.005)
        val upper = angle(4810.0 - eye, 20_000.0)
        assertTrue("${h.upperAt(90.0)} against $upper", h.upperAt(90.0) >= upper - 1e-4 && h.upperAt(90.0) <= upper + 0.01)
        // As ref-49: terrain beyond the gap raises the lower bound.
        val beyond = FunctionTerrain(interlaken) { d, t ->
            if (d >= 30_000 && d < 30_100 && t in 80.0..100.0) eye + d * tan(Math.toRadians(6.0)) + c * d * d else terrain.f(d, t)
        }
        val h2 = traceHorizon(beyond, interlaken, at(90.0), never)!!
        assertFalse(h2.completeAt(90.0))
        assertEquals(6.0, h2.lowerAt(90.0), 0.005)
        assertEquals(h.upperAt(90.0), h2.upperAt(90.0), 1e-6)
        // As ref-51: seen from ground at 2498.3 m the same gap reaches less high.
        val high = FunctionTerrain(interlaken) { d, t -> if (d < 1) 2498.3 else terrain.f(d, t).let { if (it == eye) 2498.3 else it } }
        val h3 = traceHorizon(high, interlaken, at(90.0), never)!!
        assertEquals(angle(4810.0 - 2498.3, 20_000.0), h3.upperAt(90.0), 0.01)
    }

    @Test
    fun aNearRidgeMakesTheHorizonCompleteDespiteAGap() {
        // As ref-47: a ridge at 30° from 1 km; data missing from 40 to 66.8 km.
        val eye = 500.0
        val terrain = FunctionTerrain(interlaken) { d, t ->
            when {
                d >= 40_000 && d < 66_800 && t in 170.0..190.0 -> Double.NaN
                d >= 1000 && d < 1100 && t in 170.0..190.0 -> eye + d * tan(Math.toRadians(30.0)) + c * d * d
                else -> eye
            }
        }
        val h = traceHorizon(terrain, interlaken, at(180.0), never)!!
        assertTrue(h.completeAt(180.0))
        assertEquals(30.0, h.lowerAt(180.0), 0.005)
        assertEquals(h.lowerAt(180.0), h.upperAt(180.0), 0.0)
    }

    @Test
    fun withoutAGroundHeightThereIsNoHorizon() {
        val terrain = FunctionTerrain(interlaken) { d, _ -> if (d < 1) Double.NaN else 500.0 }
        assertNull(traceHorizon(terrain, interlaken, at(0.0), never))
        val polar = LatLon(85.2, 7.0)
        assertNull(traceHorizon(FunctionTerrain(polar) { _, _ -> 1.0 }, polar, at(0.0), never))
    }

    @Test
    fun onlyTheEyeIsReadWhenNoAzimuthIsAsked() {
        val terrain = FunctionTerrain(interlaken) { d, _ -> if (d < 1) 123.0 else 0.0 }
        val trace = HorizonTrace(terrain, interlaken, HorizonOptions(IntArray(0)))
        assertTrue(trace.advance(never))
        assertEquals(123.0, trace.eyeM, 0.0)
        assertEquals(123.0, trace.result()!!.eyeM, 0.0)
        assertTrue(terrain.reads <= 2)
    }

    /** A valley with ridges and smooth bumps, below the height bound. */
    private val rough = { d: Double, t: Double ->
        val r = Math.toRadians(t)
        500.0 + 1400.0 * (1 - exp(-d / 2500.0)) * (1 + 0.3 * sin(5 * r)) + 90.0 * sin(d / 170.0 + 3 * r) * cos(d / 260.0) +
            40.0 * abs(sin(d / 97.0))
    }

    @Test
    fun stoppingWhereNothingFartherCanRiseGivesTheSameHorizon() {
        val azimuths = HorizonOptions(IntArray(36) { it * 40 })
        val early = HorizonTrace(FunctionTerrain(interlaken, rough), interlaken, azimuths)
        assertTrue(early.advance(never))
        val full = HorizonTrace(FunctionTerrain(interlaken, rough), interlaken, azimuths).also { it.stopEarly = false }
        assertTrue(full.advance(never))
        val a = early.result()!!
        val b = full.result()!!
        for (i in 0 until 36) {
            val az = i * 10.0
            assertEquals("lower at $az°", b.lowerAt(az), a.lowerAt(az), 1e-3)
            assertEquals("upper at $az°", b.upperAt(az), a.upperAt(az), 1e-3)
            assertTrue(a.completeAt(az))
        }
        assertTrue("${early.samples} samples against ${full.samples}", early.samples * 2 < full.samples)
    }

    @Test
    fun theSamplesAreDenseEnoughForTerr4() {
        // Against a trace eight times as dense, each azimuth agrees well within TERR-4's ±0.05°.
        val azimuths = IntArray(36) { it * 40 + 3 }
        val normal = traceHorizon(FunctionTerrain(interlaken, rough), interlaken, HorizonOptions(azimuths), never)!!
        val dense = traceHorizon(FunctionTerrain(interlaken, rough), interlaken, HorizonOptions(azimuths, samplesPerPixel = 16), never)!!
        var worst = 0.0
        for (i in azimuths) worst = max(worst, abs(normal.lowerDeg[i] - dense.lowerDeg[i]).toDouble())
        assertTrue("$worst°", worst <= 0.01)
    }

    @Test
    fun aCancelledTraceGoesOnWhereItStoppedWithoutReadingAgain() {
        val azimuths = HorizonOptions(IntArray(180) { it * 8 })
        val whole = FunctionTerrain(interlaken, rough)
        val expected = traceHorizon(whole, interlaken, azimuths, never)!!
        // Cancelled once while the tiles of a band load, once in the middle of a band.
        val terrain = FunctionTerrain(interlaken, rough)
        var stop = false
        terrain.onPrepare = { if (terrain.prepares == 3) stop = true }
        val trace = HorizonTrace(terrain, interlaken, azimuths)
        assertFalse(trace.advance { stop })
        assertFalse(trace.done)
        stop = false
        val readsBefore = terrain.reads
        assertFalse(trace.advance { terrain.reads > readsBefore + 50_000 })
        assertTrue(trace.advance(never))
        val h = trace.result()!!
        assertArrayEquals(expected.lowerDeg, h.lowerDeg, 0f)
        assertArrayEquals(expected.upperDeg, h.upperDeg, 0f)
        assertEquals(whole.reads, terrain.reads)
        assertThrows(CancellationException::class.java) { traceHorizon(FunctionTerrain(interlaken, rough), interlaken, azimuths) { true } }
    }

    @Test
    fun raysThatEndEarlyReadNoFartherTiles() {
        // A pit: a wall up to the height bound 200 m from the observer stops every ray in the first band.
        val loaded = ArrayList<TileKey>()
        val probe = FunctionTerrain(interlaken) { dd, _ -> dd }
        val loader = TileLoader { keys, _ ->
            loaded += keys
            keys.associateWith { key ->
                val n = 512.0 * (1 shl key.z)
                val heights = DoubleArray(512 * 512) { i ->
                    val x = key.x * 512 + i % 512 + 0.5
                    val y = key.y * 512 + i / 512 + 0.5
                    val lat = Math.toDegrees(atan(sinh(PI * (1 - 2 * y / n))))
                    val lon = x / n * 360.0 - 180.0
                    val d = probe.at(LatLon(lat, lon))
                    if (d < 200) 500.0 else 4810.0
                }
                TileAnswer.Data(DemTile.ofHeights(key, heights, 512))
            }
        }
        val terrain = TileTerrain(loader)
        val h = traceHorizon(terrain, interlaken, HorizonOptions(), never)!!
        assertTrue(h.complete)
        assertEquals(angle(4310.0, 200.0), h.lowerAt(123.4), 0.3)
        assertTrue(loaded.toString(), loaded.all { it.z == 14 })
        assertTrue(loaded.size <= 4)
        assertEquals(loaded.toSet(), terrain.tilesRead())
    }

    /** A terrain that counts the heights read, by zoom, and passes on whether a tile holds no data only when [tell]. */
    private class Counting(val terrain: Terrain, val tell: Boolean) : Terrain by terrain {
        val reads = LongArray(15)

        override fun heightAtPixel(x: Double, y: Double, demZoom: Int): Double {
            reads[demZoom]++
            return terrain.heightAtPixel(x, y, demZoom)
        }

        override fun withoutData(key: TileKey): Boolean = tell && terrain.withoutData(key)
    }

    @Test
    fun samplesInTilesWithoutDataAreNotReadAndTheHorizonIsTheSame() {
        // Low hills, over which every ray goes on to 150 km, at zooms 12 and 14; every tile of zooms 10
        // and 11 unavailable (BUDGET-4's partial horizon).
        val probe = FunctionTerrain(interlaken) { d, t -> 500.0 + 5.0 * sin(d / 230.0 + t / 20.0) }
        val made = HashMap<TileKey, TileAnswer>()
        val loader = TileLoader { keys, _ ->
            keys.associateWith { key ->
                made.getOrPut(key) {
                    if (key.z <= 11) return@getOrPut TileAnswer.Unavailable
                    val n = 512.0 * (1 shl key.z)
                    val heights = DoubleArray(512 * 512) { i ->
                        val lat = Math.toDegrees(atan(sinh(PI * (1 - 2 * (key.y * 512 + i / 512 + 0.5) / n))))
                        val lon = (key.x * 512 + i % 512 + 0.5) / n * 360.0 - 180.0
                        Math.round(probe.at(LatLon(lat, lon)) * 256.0) / 256.0
                    }
                    TileAnswer.Data(DemTile.ofHeights(key, heights, 512))
                }
            }
        }
        val azimuths = HorizonOptions(IntArray(90) { it * 16 })
        val skipping = Counting(TileTerrain(loader), tell = true)
        val reading = Counting(TileTerrain(loader), tell = false)
        val a = traceHorizon(skipping, interlaken, azimuths, never)!!
        val b = traceHorizon(reading, interlaken, azimuths, never)!!
        assertArrayEquals(b.lowerDeg, a.lowerDeg, 0f)
        assertArrayEquals(b.upperDeg, a.upperDeg, 0f)
        assertTrue("the far data is missing", (0 until 90).any { a.upperDeg[it * 16] > a.lowerDeg[it * 16] })
        assertEquals(reading.tilesRead(), skipping.tilesRead())
        // No height of zoom 10 or 11 is read where the trace knows those tiles hold no data; the rest alike.
        assertEquals(0L, skipping.reads[10] + skipping.reads[11])
        assertTrue(reading.reads[10] > 0 && reading.reads[11] > 0)
        assertArrayEquals(reading.reads.copyOf(10), skipping.reads.copyOf(10))
        assertEquals(reading.reads[12], skipping.reads[12])
        assertEquals(reading.reads[14], skipping.reads[14])
    }

    @Test
    fun betweenGridAzimuthsAnglesAreLinearAndCompletenessNeedsBothNeighbours() {
        val lower = FloatArray(AZIMUTHS) { 1f }
        val upper = FloatArray(AZIMUTHS) { 1f }
        lower[1] = 3f
        upper[1] = 5f
        lower[1439] = 2f
        upper[1439] = 2f
        val h = Horizon(lower, upper)
        assertEquals(1.0, h.lowerAt(0.0), 0.0)
        assertEquals(2.0, h.lowerAt(0.125), 1e-9)
        assertFalse(h.completeAt(0.125))
        assertEquals(5.0, h.upperAt(0.125), 0.0)
        assertTrue(h.completeAt(0.0))
        assertEquals(1.0, h.upperAt(0.0), 0.0)
        assertFalse(h.completeAt(0.25))
        assertEquals(3.0, h.lowerAt(0.25), 0.0)
        assertEquals(5.0, h.upperAt(0.25), 0.0)
        // Around north: 359.75° and 0°.
        assertEquals(1.5, h.lowerAt(359.875), 1e-9)
        assertTrue(h.completeAt(359.875))
        assertEquals(1.5, h.upperAt(359.875), 1e-9)
        assertEquals(1.5, h.lowerAt(-0.125), 1e-9)
        assertEquals(1.0, h.lowerAt(360.0), 0.0)
        assertFalse(h.complete)
        assertTrue(Horizon(FloatArray(AZIMUTHS), FloatArray(AZIMUTHS)).complete)
        assertThrows(IllegalArgumentException::class.java) { Horizon(FloatArray(10), FloatArray(10)) }
    }

    @Test
    fun theHeightBoundIs4810mInTheAlpsRegionAnd8849mElsewhere() {
        // ref-52, and the bounds of TERR-5's region, which count as inside.
        assertEquals(4810.0, heightBound(LatLon(46.7, 7.9)), 0.0)
        assertEquals(4810.0, heightBound(LatLon(59.9, 8.6)), 0.0)
        assertEquals(8849.0, heightBound(LatLon(27.9, 86.9)), 0.0)
        assertEquals(8849.0, heightBound(LatLon(43.35, 42.44)), 0.0)
        assertEquals(4810.0, heightBound(LatLon(35.0, -25.0)), 0.0)
        assertEquals(4810.0, heightBound(LatLon(72.0, 35.0)), 0.0)
        assertEquals(8849.0, heightBound(LatLon(34.999, 0.0)), 0.0)
        assertEquals(8849.0, heightBound(LatLon(72.001, 0.0)), 0.0)
        assertEquals(8849.0, heightBound(LatLon(46.0, 35.001)), 0.0)
        assertEquals(8849.0, heightBound(LatLon(46.0, -25.001)), 0.0)
        assertEquals(4810.0, heightBound(LatLon(46.0, 367.9)), 0.0)
    }

    /**
     * A [TileTerrain] over [answer] that counts each tile's loads and the tiles its reader holds
     * (prepared and not released), and the most it held at once.
     */
    private class Holding(answer: (TileKey) -> TileAnswer) : Terrain {
        val loads = HashMap<TileKey, Int>()
        val held = HashSet<TileKey>()
        var peak = 0
        val terrain = TileTerrain({ keys, _ ->
            for (key in keys) loads.merge(key, 1, Int::plus)
            keys.associateWith(answer)
        })

        override fun prepare(keys: Collection<TileKey>, cancel: Cancel) {
            terrain.prepare(keys, cancel)
            held += keys
            peak = max(peak, held.size)
        }

        override fun release(keys: Collection<TileKey>) {
            terrain.release(keys)
            held -= keys.toSet()
        }

        override fun height(p: LatLon, demZoom: Int): Double = terrain.height(p, demZoom)

        override fun heightAtPixel(x: Double, y: Double, demZoom: Int): Double = terrain.heightAtPixel(x, y, demZoom)

        override fun tilesRead(): Set<TileKey> = terrain.tilesRead()

        override fun withoutData(key: TileKey): Boolean = terrain.withoutData(key)
    }

    private fun assertSameHorizon(expected: Horizon, actual: Horizon) {
        assertArrayEquals(expected.lowerDeg, actual.lowerDeg, 0f)
        assertArrayEquals(expected.upperDeg, actual.upperDeg, 0f)
        assertEquals(expected.eyeM, actual.eyeM, 0.0)
    }

    @Test
    fun aReleasingTraceHoldsFewTilesTowardsThePoles() {
        // BUDGET-6: on a plain, tiles shrink with the cosine of the latitude, and the whole horizon reads
        // about 1400 tiles of 768 KiB at 78° N and 3200 at 85° S, more than a heap holds (a 192 MiB
        // emulator stopped at Rjukan, 274 tiles, and a JVM of 2 GiB at 89° S). Released behind the
        // rays, at most about 90 are held at once, each is loaded once, and the horizon is the same.
        val plain = TileAnswer.Data(DemTile.ofHeights(TileKey(10, 0, 0), DoubleArray(512 * 512) { 500.0 }, 512))
        val svalbard = LatLon(78.2232, 15.6267)
        val keeping = Holding { plain }
        val kept = traceHorizon(keeping, svalbard, HorizonOptions(), never)!!
        assertTrue("${keeping.peak} tiles kept", keeping.peak > 1000)
        for (p in listOf(svalbard, LatLon(-85.0511, 10.0))) {
            val releasing = Holding { plain }
            val released = traceHorizon(releasing, p, HorizonOptions(releaseTiles = true), never)!!
            if (p == svalbard) {
                assertSameHorizon(kept, released)
                assertEquals(keeping.loads.keys, releasing.loads.keys)
                assertEquals(keeping.terrain.tilesRead(), releasing.terrain.tilesRead())
            }
            // Towards the pole the map ends within 150 km at 85° S: no ground there, an upper bound.
            assertEquals(p.lat > 0, released.complete)
            assertTrue("$p: ${releasing.loads.size} tiles read", releasing.loads.size > 1000)
            assertTrue("$p: ${releasing.peak} tiles held", releasing.peak <= 100)
            assertEquals("$p: no tile loaded twice", emptyMap<TileKey, Int>(), releasing.loads.filterValues { it > 1 })
            assertEquals(emptySet<TileKey>(), releasing.held)
        }
    }

    @Test
    fun atTheMapsLimitTheSamplesFollowThePixelsWithinTheMap() {
        // Round 13: at 85° S the zoom 10 band reaches 86.4° S, beyond the map (EARTH-2), where no
        // pixel lies; its samples were half a pixel of 86.4° apart, 111 million in all. Half a pixel at
        // the map's limit is 1.37 times wider: 90 million, the same 3216 tiles.
        val plain = TileAnswer.Data(DemTile.ofHeights(TileKey(10, 0, 0), DoubleArray(512 * 512) { 500.0 }, 512))
        val terrain = Holding { plain }
        val trace = HorizonTrace(terrain, LatLon(-MAX_LATITUDE, 10.0), HorizonOptions(releaseTiles = true))
        assertTrue(trace.advance(never))
        assertEquals(3216, terrain.loads.size)
        assertTrue("${trace.samples} samples", trace.samples in 85_000_000L..95_000_000L)
    }

    @Test
    fun aReleasingTraceGivesTheSameHorizonOverMixedTerrain() {
        // Low ridges of four kinds by tile, over which most rays go on to 150 km, and a high tile of zoom
        // 12 east of the position that stops rays early; at zoom 14 a third of the tiles not published (zooms 13 and 12
        // stand in, TERR-2) and at zoom 10 some unavailable (gaps with upper bounds); at 69.65° N, where
        // the far band takes several sectors; once cancelled while a band loads and once within a band.
        val ridges = Array(5) { k ->
            val heights = DoubleArray(512 * 512) { i ->
                val c = i % 512
                val r = i / 512
                val h = if (k == 4) 2200.0 + c else 300.0 + 5.0 * (1.0 + sin((c + r * (k + 1)) / (170.0 + 90 * k)))
                Math.round(h * 256.0) / 256.0
            }
            TileAnswer.Data(DemTile.ofHeights(TileKey(14, 0, 0), heights, 512))
        }
        val tromso = LatLon(69.6492, 18.9553)
        val home = tilesAt(tromso, 12).first()
        val answer = { key: TileKey ->
            when {
                key.z == 14 && (key.x + key.y) % 3 == 0 -> TileAnswer.NotPublished
                key.z == 13 && (key.x * 3 + key.y) % 7 == 0 -> TileAnswer.NotPublished
                key.z == 12 && key.x == home.x + 1 && key.y == home.y -> ridges[4]
                key.z == 10 && (key.x * 7 + key.y) % 5 == 0 -> TileAnswer.Unavailable
                else -> ridges[(key.x * 5 + key.y * 3 + key.z).mod(4)]
            }
        }
        val keeping = Holding(answer)
        val kept = traceHorizon(keeping, tromso, HorizonOptions(), never)!!
        assertTrue("gaps", (0 until AZIMUTHS).any { kept.upperDeg[it] > kept.lowerDeg[it] })
        assertTrue("rays that end early", (0 until AZIMUTHS).any { kept.lowerDeg[it] > 5f })
        val releasing = Holding(answer)
        var stop = false
        var prepares = 0
        var reads = 0L
        val counting = object : Terrain by releasing {
            override fun prepare(keys: Collection<TileKey>, cancel: Cancel) {
                if (++prepares == 3) stop = true
                releasing.prepare(keys, cancel)
            }

            override fun heightAtPixel(x: Double, y: Double, demZoom: Int): Double {
                reads++
                return releasing.heightAtPixel(x, y, demZoom)
            }
        }
        val trace = HorizonTrace(counting, tromso, HorizonOptions(releaseTiles = true))
        assertFalse(trace.advance { stop })
        stop = false
        val readsBefore = reads
        assertFalse(trace.advance { reads > readsBefore + 200_000 })
        assertTrue(trace.advance(never))
        assertSameHorizon(kept, trace.result()!!)
        assertTrue("${releasing.peak} of ${keeping.peak} tiles held", releasing.peak * 4 < keeping.peak)
        assertEquals(keeping.loads.keys, releasing.loads.keys)
        assertEquals(emptyMap<TileKey, Int>(), releasing.loads.filterValues { it > 1 })
        assertEquals(emptySet<TileKey>(), releasing.held)
    }

    @Test
    fun aReleasingTraceOfSomeAzimuthsGivesTheirHorizon() {
        val answer = { key: TileKey ->
            TileAnswer.Data(DemTile.ofHeights(key, DoubleArray(512 * 512) { i -> 600.0 + (i % 512) * 2.0 + (key.x % 3) * 150.0 }, 512))
        }
        val azimuths = IntArray(48) { it * 30 + 7 }
        val p = LatLon(60.0, 10.0)
        val kept = traceHorizon(Holding(answer), p, HorizonOptions(azimuths), never)!!
        val releasing = Holding(answer)
        val released = traceHorizon(releasing, p, HorizonOptions(azimuths, releaseTiles = true), never)!!
        for (i in azimuths) {
            assertEquals(kept.lowerDeg[i], released.lowerDeg[i], 0f)
            assertEquals(kept.upperDeg[i], released.upperDeg[i], 0f)
        }
        assertEquals(emptyMap<TileKey, Int>(), releasing.loads.filterValues { it > 1 })
        assertEquals(emptySet<TileKey>(), releasing.held)
    }

    @Test
    fun samplesInTilesWithoutDataAreSteppedOverToTheSameHorizon() {
        // BUDGET-4's horizon with its far tiles unavailable: the bands of zooms 10 and 11 hold no
        // data, a few tiles of zoom 12 neither, a high tile of zoom 12 stops some rays; most samples
        // lie in tiles without data and are stepped over, to the same horizon as sample by sample,
        // also in release mode cancelled within a band.
        val interlaken = LatLon(46.6863, 7.8632)
        val home = tilesAt(interlaken, 12).first()
        val tiles = HashMap<TileKey, TileAnswer>()
        val heights = { key: TileKey ->
            DoubleArray(512 * 512) { i ->
                val high = key.z == 12 && key.x == home.x - 1
                val h = if (high) 2600.0 + i % 512 else 560.0 + 40.0 * sin((i % 512 + key.x) / 60.0)
                Math.round(h * 256.0) / 256.0
            }
        }
        val answer = { key: TileKey ->
            tiles.getOrPut(key) {
                val gap = key.z <= 11 || (key.z == 12 && (key.x * 3 + key.y) % 4 == 0 && key != home)
                if (gap) TileAnswer.Unavailable else TileAnswer.Data(DemTile.ofHeights(key, heights(key), 512))
            }
        }
        val single = HorizonTrace(Holding(answer), interlaken).apply { stepOverBlank = false }
        assertTrue(single.advance(never))
        val expected = single.result()!!
        assertFalse("gaps", expected.complete)
        assertEquals(0L, single.steppedOver)
        val stepping = HorizonTrace(Holding(answer), interlaken)
        assertTrue(stepping.advance(never))
        assertSameHorizon(expected, stepping.result()!!)
        assertEquals(single.samples, stepping.samples)
        assertTrue("${stepping.steppedOver} of ${stepping.samples} samples stepped over", stepping.steppedOver * 5 > stepping.samples * 2)
        var reads = 0L
        val releasing = Holding(answer)
        val counting = object : Terrain by releasing {
            override fun heightAtPixel(x: Double, y: Double, demZoom: Int): Double {
                reads++
                return releasing.heightAtPixel(x, y, demZoom)
            }
        }
        val released = HorizonTrace(counting, interlaken, HorizonOptions(releaseTiles = true))
        assertFalse(released.advance { reads > 50_000 })
        assertTrue(released.advance(never))
        assertSameHorizon(expected, released.result()!!)
        assertEquals(emptySet<TileKey>(), releasing.held)
        // With the eye above the height bound the bound's angle does not fall with distance: no sample is stepped over.
        val summit = { key: TileKey ->
            if (key.z <= 11) TileAnswer.Unavailable else TileAnswer.Data(DemTile.ofHeights(key, DoubleArray(512 * 512) { 4900.0 }, 512))
        }
        val high = HorizonTrace(Holding(summit), interlaken)
        assertTrue(high.advance(never))
        val highSingle = HorizonTrace(Holding(summit), interlaken).apply { stepOverBlank = false }
        assertTrue(highSingle.advance(never))
        assertSameHorizon(highSingle.result()!!, high.result()!!)
        assertEquals(0L, high.steppedOver)
    }

    @Test
    fun aStatedHorizonIsInterpolatedAroundTheCircle() {
        val flat = horizonOf(listOf(0.0 to 5.0))
        assertTrue(flat.complete)
        assertEquals(5.0, flat.lowerAt(271.3), 0.0)
        val two = horizonOf(listOf(90.0 to 10.0, 270.0 to 20.0))
        assertEquals(10.0, two.lowerAt(90.0), 1e-6)
        assertEquals(15.0, two.lowerAt(180.0), 1e-6)
        assertEquals(15.0, two.lowerAt(0.0), 1e-6)
        assertEquals(17.5, two.lowerAt(315.0), 1e-6)
        assertTrue(two.complete)
        assertEquals(two.lowerAt(12.3), two.upperAt(12.3), 0.0)
        // Of two entries at one azimuth the later counts.
        assertEquals(7.0, horizonOf(listOf(0.0 to 5.0, 360.0 to 7.0)).lowerAt(0.0), 0.0)
    }
}
