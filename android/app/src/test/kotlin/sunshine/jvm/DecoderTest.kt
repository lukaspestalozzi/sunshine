package sunshine.jvm

import java.io.File
import java.nio.ByteBuffer
import java.security.MessageDigest
import kotlin.concurrent.thread
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import sunshine.app.platform.PlatformDecoder
import sunshine.harness.cases.CaseFile
import sunshine.harness.cases.ElevationInput

/**
 * The app's tile decoder on every pinned tile (design D1, D6.1; TERR-1): each of the 1057 tiles of
 * `spec/testdata/` decodes through `PlatformDecoder` to 512 × 512 opaque pixels that are bit for bit
 * those of libwebp (the oracle `libwebp-argb-sha256.txt`, made with Pillow, independently of
 * Android), and the pixels that the cases name read exactly the heights the cases expect.
 */
@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(application = android.app.Application::class)
class DecoderTest {
    private val root = File(System.getProperty("sunshine.root") ?: error("sunshine.root is not set (android/build.gradle.kts sets it)"))
    private val decoder = PlatformDecoder()

    private class Row(val key: String, val status: Int, val bytes: Long, val sha256: String)

    private val rows: List<Row> by lazy {
        val lines = File(root, "spec/testdata/manifest.csv").readLines().filter { it.isNotBlank() }
        assertEquals("z,x,y,status,bytes,sha256,sets", lines[0])
        lines.drop(1).map { line ->
            val c = line.split(',')
            Row("${c[0]}/${c[1]}/${c[2]}", c[3].toInt(), c[4].toLong(), c[5])
        }
    }

    private val oracle: Map<String, String> by lazy {
        val text = javaClass.getResourceAsStream("/sunshine/jvm/libwebp-argb-sha256.txt")!!.bufferedReader().readText()
        text.lines().filter { it.isNotBlank() && !it.startsWith("#") }.associate { line ->
            val (key, sha) = line.split(' ')
            key to sha
        }
    }

    private fun file(key: String) = File(root, "spec/testdata/mapterhorn/$key.webp")

    private fun hex(bytes: ByteArray) = bytes.joinToString("") { "%02x".format(it) }

    /** The SHA-256 of pixels as big-endian ARGB, the oracle's form. */
    private fun pixelHash(pixels: IntArray): String {
        val buffer = ByteBuffer.allocate(pixels.size * 4)
        buffer.asIntBuffer().put(pixels)
        return hex(MessageDigest.getInstance("SHA-256").digest(buffer.array()))
    }

    /** TERR-1, written here from the spec: h = R × 256 + G + B / 256 − 32 768. */
    private fun height(argb: Int) = ((argb shr 16) and 0xFF) * 256.0 + ((argb shr 8) and 0xFF) + (argb and 0xFF) / 256.0 - 32_768.0

    @Test
    fun everyPinnedTileDecodesBitForBitAsLibwebpDecodesIt() {
        val published = rows.filter { it.status == 200 }
        assertEquals(1057, published.size)
        assertEquals(published.map { it.key }.toSet(), oracle.keys)
        val wrong = ArrayList<String>()
        for (row in published) {
            val bytes = file(row.key).readBytes()
            // The file is the pinned one, unchanged (spec/testdata/SETS.md).
            assertEquals(row.key, row.bytes, bytes.size.toLong())
            assertEquals(row.key, row.sha256, hex(MessageDigest.getInstance("SHA-256").digest(bytes)))
            val pixels = decoder.decode(bytes)
            if (pixels == null) {
                wrong += "${row.key}: does not decode to 512 × 512"
                continue
            }
            if (pixels.any { it ushr 24 != 0xFF }) wrong += "${row.key}: a pixel that is not opaque"
            val hash = pixelHash(pixels)
            if (hash != oracle[row.key]) wrong += "${row.key}: pixels ${hash.take(12)}…, libwebp ${oracle[row.key]?.take(12)}…"
        }
        assertTrue("${wrong.size} of ${published.size} tiles:\n" + wrong.joinToString("\n"), wrong.isEmpty())
    }

    @Test
    fun theCasesSampledPixelsReadTheirExpectedHeights() {
        var checked = 0
        for (folder in File(root, "spec/cases").listFiles()!!.filter { File(it, "case.toml").isFile }.sortedBy { it.name }) {
            val case = CaseFile.read(folder)
            val samples = (case.input as? ElevationInput)?.samples ?: continue
            val heights = case.expected["sample_heights_m"] as List<*>?
            samples.forEachIndexed { i, s ->
                val key = "${s.tile.z}/${s.tile.x}/${s.tile.y}"
                val pixels = decoder.decode(file(key).readBytes())
                assertNotNull("${case.name}: $key", pixels)
                val argb = pixels!![s.row * 512 + s.column]
                assertEquals("${case.name}: the colour of sample $i", s.rgb, argb and 0xFFFFFF)
                if (heights != null) assertEquals("${case.name}: the height of sample $i", heights[i] as Double, height(argb), 0.0)
                checked++
            }
        }
        assertTrue("no case samples a pinned pixel", checked >= 16)
    }

    @Test
    fun aTileDecodesTheSameOnAnotherThread() {
        // The case runner computes each case on a thread of its own.
        val bytes = file("12/2137/1445").readBytes()
        val here = decoder.decode(bytes)!!
        var there: IntArray? = null
        thread { there = PlatformDecoder().decode(bytes) }.join()
        assertArrayEquals(here, there)
        assertEquals(oracle["12/2137/1445"], pixelHash(here))
    }
}
