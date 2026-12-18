package sunshine.harness.cases.kinds

import java.io.File
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.asin
import kotlin.math.atan
import kotlin.math.atan2
import kotlin.math.cos
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sin
import kotlin.math.sqrt
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.GraphicsMode
import sunshine.app.platform.PlatformDecoder
import sunshine.core.Cancel
import sunshine.core.Horizon
import sunshine.core.HorizonOptions
import sunshine.core.LatLon
import sunshine.core.TileAnswer
import sunshine.core.TileKey
import sunshine.core.TileLoader
import sunshine.core.TileTerrain
import sunshine.core.decodeDem
import sunshine.core.globalPixel
import sunshine.core.tilesAt
import sunshine.core.tilesAtPixel
import sunshine.core.traceHorizon
import sunshine.harness.cases.PinnedTiles
import sunshine.harness.cases.TestRoot

/**
 * The app's horizon (TERR-4, TERR-5) on the pinned tile sets of `spec/testdata/SETS.md`, decoded by
 * the app's decoder: the tiles it reads (BUDGET-5: at most 53 at Interlaken and Lauterbrunnen, and
 * none outside the set), its time with the tiles decoded and in memory (BUDGET-4 is a device budget:
 * printed here, not checked), its agreement with TERR-4's definition sampled far more densely, and
 * the plausibility horizons of SETS.md section 2 with their pass rule (informative there; held here
 * as a smoke test of the whole path from the file to the angle).
 */
@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
class HorizonOnPinnedTilesTest {
    private val never = Cancel { false }

    /** The centres of the point sets (SETS.md section 1). */
    private val places = linkedMapOf(
        "T-INT" to LatLon(46.6863, 7.8632),
        "T-LAU" to LatLon(46.5935, 7.9091),
        "T-GRI" to LatLon(46.6242, 8.0414),
        "T-MUE" to LatLon(46.5590, 7.8920),
        "T-KS" to LatLon(46.5853, 7.9610),
        "T-RAT" to LatLon(47.4399, 11.8941),
        "T-RJU" to LatLon(59.8787, 8.5942)
    )

    /** A loader over the pinned tiles of [set], decoded by the app's own `decodeDem`; a tile outside the set throws. */
    private fun loader(set: String): TileLoader {
        val tiles = pinned.forSets(listOf(set))
        return TileLoader { keys, _ ->
            tiles.load(keys, { key, data -> decodeDem(key, data.bytes, data.decoder) }, TileAnswer.NotPublished)
        }
    }

    /** A loader that answers from tiles already decoded (the tiles in memory of BUDGET-4). */
    private fun inMemory(answers: Map<TileKey, TileAnswer>) = TileLoader { keys, _ -> keys.associateWith { answers.getValue(it) } }

    private class Measured(val horizon: Horizon, val tiles: Set<TileKey>, val coldMs: Double, val warmMs: Double)

    private companion object {
        /** The pinned tiles, decoded once for all the tests of this class (the sandbox keeps the class). */
        val pinned by lazy { PinnedTiles(TestRoot.dir, PlatformDecoder(), cacheTiles = 400) }
        val measured = HashMap<String, Measured>()
    }

    private fun measure(set: String): Measured = measured.getOrPut(set) {
        val p = places.getValue(set)
        val cold = TileTerrain(loader(set))
        val started = System.nanoTime()
        val h = traceHorizon(cold, p, HorizonOptions(), never)!!
        val coldMs = (System.nanoTime() - started) / 1e6
        val tiles = cold.tilesRead()
        val answers = loader(set).load(tiles, never)
        val warm = (0 until 5).map {
            val terrain = TileTerrain(inMemory(answers))
            val t0 = System.nanoTime()
            traceHorizon(terrain, p, HorizonOptions(), never)
            (System.nanoTime() - t0) / 1e6
        }.sorted()
        val byZoom = tiles.groupingBy { it.z }.eachCount().toSortedMap().entries.joinToString(", ") { "z${it.key} ${it.value}" }
        println(
            "HORIZON $set: ${tiles.size} tiles ($byZoom), first trace with decoding ${"%.0f".format(
                coldMs
            )} ms, tiles in memory ${"%.0f".format(warm[2])} ms (median of 5, ${warm.joinToString(" ") {
                "%.0f".format(it)
            }})"
        )
        Measured(h, tiles, coldMs, warm[2])
    }

    @Test
    fun aHorizonReadsAtMost53TilesOfItsSetAndIsComplete() {
        for (set in places.keys) {
            val m = measure(set)
            assertTrue("$set: the horizon is complete where every tile is there", m.horizon.complete)
            assertTrue("$set: ${m.tiles.size} tiles", m.tiles.isNotEmpty())
        }
        // BUDGET-5's scenarios: Interlaken and Lauterbrunnen at the reference setup.
        assertTrue("T-INT: ${measure("T-INT").tiles.size} tiles", measure("T-INT").tiles.size <= 53)
        assertTrue("T-LAU: ${measure("T-LAU").tiles.size} tiles", measure("T-LAU").tiles.size <= 53)
    }

    @Test
    fun theHorizonAgreesWithItsDefinitionWithinAHundredthOfADegree() {
        for (set in listOf("T-INT", "T-LAU")) {
            val p = places.getValue(set)
            val app = measure(set).horizon
            val terrain = TileTerrain(within(set))
            var worst = 0.0
            var worstAt = ""
            // Every 8°, and the azimuth where an earlier trace missed the terrain rising up to the edge at 6 km.
            for (i in (0 until 1440 step 32) + listOf(729)) {
                val azimuth = i * 0.25
                val (angle, at) = definition(terrain, p, azimuth)
                val d = abs(app.lowerDeg[i] - angle)
                if (d > worst) {
                    worst = d
                    worstAt =
                        "$azimuth° (the app ${"%.4f".format(
                            app.lowerDeg[i]
                        )}°, the definition ${"%.4f".format(angle)}° at ${"%.0f".format(at)} m)"
                }
            }
            println("HORIZON $set: largest difference to the definition sampled at 1/32 pixel ${"%.4f".format(worst)}° at $worstAt")
            assertTrue("$set: $worst° at $worstAt", worst <= 0.01)
        }
    }

    /** A loader over the pinned tiles of [set] in which a tile outside the set is unavailable. */
    private fun within(set: String): TileLoader {
        val tiles = loader(set)
        return TileLoader { keys, cancel ->
            val inSet = keys.filter { pinned.row(it)?.sets?.contains(set) == true }
            tiles.load(inSet, cancel) + (keys - inSet.toSet()).associateWith { TileAnswer.Unavailable }
        }
    }

    /**
     * TERR-4's horizon angle at [azimuth] by its definition: the largest angle of the terrain from
     * 5 m to 150 km, sampled every 1/32 pixel of TERR-4's zoom at each distance (every 1/1000 of the
     * distance near the observer), with the ray's end where no terrain up to TERR-5's height bound
     * could rise above the largest angle found; with the distance at which it is found.
     */
    private fun definition(terrain: TileTerrain, p: LatLon, azimuth: Double): Pair<Double, Double> {
        val r = 6_371_000.0
        val c = (1 - 0.13) / (2 * r)
        terrain.prepare(tilesAt(p, 14), never)
        val eye = terrain.height(p, 14)
        val rise = (if (p.lat in 35.0..72.0 && p.lon in -25.0..35.0) 4810.0 else 8849.0) - eye
        val turn = if (rise < 0) sqrt(-rise / c) else 0.0
        var best = Double.NEGATIVE_INFINITY
        var bestAt = 0.0
        var prepared = emptySet<TileKey>()
        var d = 5.0
        while (d <= 150_000.0) {
            val far = max(d, turn)
            if (best >= rise / far - c * far) break
            val zoom = when {
                d < 1_500.0 -> 14
                d < 6_000.0 -> 12
                d < 25_000.0 -> 11
                else -> 10
            }
            val q = destination(p, azimuth, d, r)
            val pixel = globalPixel(q, zoom)
            val keys = tilesAtPixel(pixel[0], pixel[1], zoom)
            if (keys != prepared) terrain.prepare(keys, never)
            prepared = keys
            val t = (terrain.heightAtPixel(pixel[0], pixel[1], zoom) - eye) / d - c * d
            if (t > best) {
                best = t
                bestAt = d
            }
            val pixelM = 2 * PI * r * cos(Math.toRadians(q.lat)) / (512 shl zoom)
            d += min(d / 1_000.0, pixelM / 32)
        }
        return Math.toDegrees(atan(best)) to bestAt
    }

    @Test
    fun withItsFarTilesUnavailableTheHorizonBoundsTheCompleteOne() {
        // BUDGET-4's partial horizon: every tile of zoom 10 and 11 unavailable at Interlaken. TERR-5:
        // the complete horizon lies between the bounds. Times with the tiles in memory are printed.
        val p = places.getValue("T-INT")
        val complete = measure("T-INT")
        val answers = loader("T-INT").load(complete.tiles, never)
        fun trace(partial: Boolean): Pair<Horizon, Double> {
            val terrain = TileTerrain(
                TileLoader { keys, _ -> keys.associateWith { if (partial && it.z <= 11) TileAnswer.Unavailable else answers.getValue(it) } }
            )
            val t0 = System.nanoTime()
            val h = traceHorizon(terrain, p, HorizonOptions(), never)!!
            return h to (System.nanoTime() - t0) / 1e6
        }
        val runs = (0 until 5).map { trace(false).second to trace(true) }
        val partial = runs.last().second.first
        val full = complete.horizon
        for (i in 0 until 1440) {
            assertTrue("at ${i * 0.25}°", partial.lowerDeg[i] <= full.lowerDeg[i] && full.lowerDeg[i] <= partial.upperDeg[i])
        }
        assertTrue(!partial.complete)
        val completeMs = runs.map { it.first }.sorted()[2]
        val partialMs = runs.map { it.second.second }.sorted()[2]
        println(
            "HORIZON T-INT with zoom 10 and 11 unavailable: ${"%.0f".format(partialMs)} ms against ${"%.0f".format(completeMs)} ms " +
                "complete (tiles in memory, medians of 5), ${(0 until 1440).count { partial.upperDeg[it] > partial.lowerDeg[it] }} " +
                "azimuths incomplete"
        )
    }

    @Test
    fun theHorizonsPassThePlausibilityHorizonsOfSets() {
        val table = plausibility()
        val names = listOf("T-INT", "T-LAU", "T-GRI", "T-MUE", "T-KS")
        val failures = ArrayList<String>()
        var worstUnder = 0.0
        for ((column, set) in names.withIndex()) {
            val p = places.getValue(set)
            val h = measure(set).horizon
            val terrain = TileTerrain(loader(set))
            for ((azimuth, values) in table) {
                val reference = values[column]
                val app = h.lowerAt(azimuth)
                worstUnder = max(worstUnder, reference - app)
                if (app < reference - 1.0) failures += "$set at $azimuth°: ${"%.2f".format(app)}° under $reference° by more than 1.0°"
                if (reference >= 3.0 && app > reference + 1.0 && nearAngle(terrain, p, azimuth) < app - 0.05) {
                    failures +=
                        "$set at $azimuth°: ${"%.2f".format(app)}° over $reference° by more than 1.0°, not set by terrain within 100 m"
                }
            }
        }
        println("HORIZON plausibility: at most ${"%.2f".format(worstUnder)}° under the reference")
        assertEquals(failures.joinToString("\n"), 0, failures.size)
    }

    /** The largest angle of the terrain within 100 m of [p] towards [azimuth], at zoom 14, from the ground (SETS.md section 2's exception). */
    private fun nearAngle(terrain: TileTerrain, p: LatLon, azimuth: Double): Double {
        val r = 6_371_000.0
        val c = (1 - 0.13) / (2 * r)
        terrain.prepare(tilesAt(p, 14), never)
        val eye = terrain.height(p, 14)
        var best = -90.0
        var d = 5.0
        while (d <= 100.0) {
            val q = destination(p, azimuth, d, r)
            terrain.prepare(tilesAt(q, 14), never)
            val h = terrain.height(q, 14)
            best = max(best, Math.toDegrees(atan((h - eye - c * d * d) / d)))
            d += 0.25
        }
        return best
    }

    private fun destination(p: LatLon, azimuth: Double, d: Double, r: Double): LatLon {
        val delta = d / r
        val t = Math.toRadians(azimuth)
        val p1 = Math.toRadians(p.lat)
        val l1 = Math.toRadians(p.lon)
        val p2 = asin(sin(p1) * cos(delta) + cos(p1) * sin(delta) * cos(t))
        val l2 = l1 + atan2(sin(t) * sin(delta) * cos(p1), cos(delta) - sin(p1) * sin(p2))
        return LatLon(Math.toDegrees(p2), Math.toDegrees(l2))
    }

    /** The table of SETS.md section 2: each azimuth with the five places' angles, in its column order. */
    private fun plausibility(): List<Pair<Double, List<Double>>> {
        val lines = File(TestRoot.dir, "spec/testdata/SETS.md").readLines()
        val header = lines.indexOfFirst {
            it.startsWith(
                "| Azimuth | Interlaken (T-INT) | Lauterbrunnen (T-LAU) | Grindelwald (T-GRI) | Mürren (T-MUE) | Kleine Scheidegg (T-KS) |"
            )
        }
        check(header >= 0) { "SETS.md holds no plausibility table in the expected columns" }
        val rows = lines.drop(header + 2).takeWhile { it.startsWith("| ") }.map { line ->
            val cells = line.trim('|').split('|').map { it.trim() }
            cells[0].removeSuffix("°").toDouble() to cells.drop(1).map { it.toDouble() }
        }
        check(rows.size == 36) { "${rows.size} rows" }
        return rows
    }
}
