package sunshine.harness.world

import java.io.File
import java.nio.file.Files
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertSame
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.GraphicsMode
import sunshine.app.platform.PlatformDecoder
import sunshine.harness.cases.TestRoot
import sunshine.harness.geo.TileKeyH

/**
 * Real terrain (step 22, STEPS.md 4.3): the server answers exactly the rows of
 * `spec/testdata/manifest.csv` whose sets name one of the scenario's, a 200 row with its file
 * unchanged and a 404 row with 404; any other elevation tile fails the scenario and is answered
 * with HTTP 500.
 */
@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
class PinnedTerrainTest {
    /** The manifest's rows as this test reads them: key, status and sets. */
    private val rows: List<Triple<TileKeyH, Int, List<String>>> by lazy {
        File(TestRoot.dir, "spec/testdata/manifest.csv").readLines().drop(1).filter { it.isNotBlank() }.map {
            val c = it.split(',')
            Triple(TileKeyH(c[0].toInt(), c[1].toInt(), c[2].toInt()), c[3].toInt(), c[6].split(' '))
        }
    }

    private fun file(key: TileKeyH) = File(TestRoot.dir, "spec/testdata/mapterhorn/${key.z}/${key.x}/${key.y}.webp")

    @Test
    fun theRowsOfTheSetsAreAnsweredWithTheirFilesUnchanged() {
        val faults = ArrayList<String>()
        val terrain = PinnedTerrain(Pinned(TestRoot.dir), listOf("T-INT", "T-LAU")) { faults.add(it) }
        val held = rows.filter { (_, _, sets) -> "T-INT" in sets || "T-LAU" in sets }
        assertTrue("${held.size} rows", held.size > 100)
        for ((key, status, _) in held) {
            val answer = terrain.answer(key)
            assertEquals("$key", status, answer.status)
            assertEquals("$key", "image/webp", answer.headers["Content-Type"])
            assertArrayEquals("$key", file(key).readBytes(), answer.body)
        }
        assertTrue(faults.toString(), faults.isEmpty())
        // The pixels are the app's decoder's reading of the file.
        val first = held.first().first
        assertArrayEquals(PlatformDecoder().decode(file(first).readBytes()), terrain.pixels(first))
        assertTrue(terrain.plainM.isNaN())
    }

    @Test
    fun aTileOutsideTheSetsFailsTheScenarioAndIsAnsweredWith500() {
        val faults = ArrayList<String>()
        val terrain = PinnedTerrain(Pinned(TestRoot.dir), listOf("T-INT")) { faults.add(it) }
        val other = rows.first { (_, _, sets) -> "T-INT" !in sets && "T-ELE" in sets }.first
        assertEquals(500, terrain.answer(other).status)
        assertEquals(1, faults.size)
        assertTrue(faults[0], faults[0].contains("the elevation tile $other, outside the scenario's tile sets `T-INT`"))
        assertTrue(faults[0], faults[0].contains("`T-ELE`"))
        val nowhere = TileKeyH(3, 0, 0)
        assertEquals(500, terrain.answer(nowhere).status)
        assertEquals(2, faults.size)
        assertTrue(faults[1], faults[1].contains("no tile set holds it"))
        // Each request of it fails the scenario again.
        assertNull(terrain.tile(nowhere))
        assertEquals(3, faults.size)
    }

    @Test
    fun anUnknownSetIsRefused() {
        try {
            PinnedTerrain(Pinned(TestRoot.dir), listOf("T-INT", "T-NONE")) {}
            fail("accepted T-NONE")
        } catch (e: IllegalArgumentException) {
            assertTrue(e.message!!, e.message!!.contains("holds no tile set `T-NONE`"))
        }
    }

    @Test
    fun aRecorded404IsAnswered404AndAChangedFileIsFound() {
        // A repository of two rows: one with its file, one recorded 404.
        val dir = Files.createTempDirectory("pinned").toFile()
        try {
            val (key, _, _) = rows.first { it.second == 200 }
            val bytes = file(key).readBytes()
            val target = File(dir, "spec/testdata/mapterhorn/${key.z}/${key.x}/${key.y}.webp")
            target.parentFile.mkdirs()
            target.writeBytes(bytes)
            val line = File(TestRoot.dir, "spec/testdata/manifest.csv").readLines().first { it.startsWith("${key.z},${key.x},${key.y},") }
            val manifest = "${Pinned.HEADER}\n${line.substringBeforeLast(',')},T-ONE\n10,1,1,404,,,T-ONE\n"
            File(dir, "spec/testdata/manifest.csv").writeText(manifest)
            val pinned = Pinned(dir)
            val terrain = PinnedTerrain(pinned, listOf("T-ONE")) { fail(it) }
            assertEquals(404, terrain.answer(TileKeyH(10, 1, 1)).status)
            assertEquals(200, terrain.answer(key).status)
            assertSame(pinned.file(key), pinned.file(key))
            assertArrayEquals(bytes, pinned.tile("T-ONE", key))
            assertNull(pinned.tile("T-ONE", TileKeyH(10, 1, 1)))

            // A file that is not the one the manifest names is never served.
            target.writeBytes(bytes.copyOf().also { it[it.size - 1] = (it[it.size - 1] + 1).toByte() })
            try {
                Pinned(dir).file(key)
                fail("served a changed file")
            } catch (e: IllegalStateException) {
                assertTrue(e.message!!, e.message!!.contains("SHA-256"))
            }
        } finally {
            dir.deleteRecursively()
        }
    }

    @Test
    fun withoutTheRepositoryThePinnedSetsCannotBeRead() {
        try {
            Pinned(null).file(TileKeyH(10, 534, 361))
            fail("read without a root")
        } catch (e: IllegalStateException) {
            assertTrue(e.message!!, e.message!!.contains("sunshine.root"))
        }
    }
}
