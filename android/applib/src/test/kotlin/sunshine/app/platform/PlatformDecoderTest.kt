package sunshine.app.platform

import android.graphics.Bitmap
import java.io.ByteArrayOutputStream
import java.io.File
import java.lang.management.ManagementFactory
import java.nio.ByteBuffer
import java.security.MessageDigest
import java.util.zip.CRC32
import java.util.zip.DeflaterOutputStream
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.GraphicsMode

@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
class PlatformDecoderTest {
    private val decoder = PlatformDecoder()

    private fun pinned(path: String): ByteArray {
        val root = System.getProperty("sunshine.root") ?: error("sunshine.root is not set (android/build.gradle.kts sets it)")
        return File(root, "spec/testdata/mapterhorn/$path").readBytes()
    }

    private fun height(argb: Int): Double {
        val r = (argb shr 16) and 0xFF
        val g = (argb shr 8) and 0xFF
        val b = argb and 0xFF
        return r * 256.0 + g + b / 256.0 - 32768.0
    }

    @Test
    fun aPinnedTileDecodesBitForBitAsLibwebpDecodesIt() {
        val pixels = decoder.decode(pinned("12/2137/1445.webp"))
        assertNotNull(pixels)
        assertEquals(512 * 512, pixels!!.size)
        // The oracle: Pillow 13.0.0 (libwebp) decoded the same file to these pixels, as big-endian
        // ARGB, with this SHA-256 (design D1, spike S3); its first pixel is RGB 134, 196, 0.
        val bytes = ByteBuffer.allocate(pixels.size * 4)
        pixels.forEach { bytes.putInt(it) }
        val sha = MessageDigest.getInstance("SHA-256").digest(bytes.array()).joinToString("") { "%02x".format(it) }
        assertEquals("4e9919e917f2669d8c2aed8907115ab76a34e1f631c34f4f385cc170624b91c6", sha)
        assertEquals(1732.0, height(pixels[0]), 0.0)
        assertEquals(0xFF, pixels.map { it ushr 24 }.distinct().single())
    }

    @Test
    fun bytesThatAreNoImageGiveNull() {
        assertNull(decoder.decode(byteArrayOf(1, 2, 3, 4)))
        assertNull(decoder.decode(ByteArray(0)))
        assertNull(decoder.decodeImage("not a tile".toByteArray()))
    }

    @Test
    fun anImageOfAnotherSizeIsNoTile() {
        val bitmap = Bitmap.createBitmap(256, 256, Bitmap.Config.ARGB_8888)
        bitmap.eraseColor(0xFF808080.toInt())
        val png = ByteArrayOutputStream().also { bitmap.compress(Bitmap.CompressFormat.PNG, 100, it) }.toByteArray()
        val image = decoder.decodeImage(png)
        assertEquals(256, image!!.width)
        assertEquals(256, image.height)
        assertEquals(0xFF808080.toInt(), image.pixels[0])
        assertNull(decoder.decode(png))
    }

    @Test
    fun aTileThatClaimsAnotherSizeIsRejectedBeforeItsPixelsAreRead() {
        // A small file whose header claims 8192 × 8192 px (256 MiB of pixels): its size is read
        // first, so that no pixels of it are allocated (TERR-1: such a tile is unavailable).
        val claimed = claimedPng(8192, 8192)
        val threads = ManagementFactory.getThreadMXBean() as com.sun.management.ThreadMXBean
        val before = threads.currentThreadAllocatedBytes
        assertNull(decoder.decode(claimed))
        val allocated = threads.currentThreadAllocatedBytes - before
        assertTrue("allocated $allocated bytes", allocated < 16L * 1024 * 1024)
    }

    /** A PNG whose header says [width] × [height] px, with the pixels of its first row only. */
    private fun claimedPng(width: Int, height: Int): ByteArray {
        fun chunk(type: String, data: ByteArray): ByteArray {
            val crc = CRC32().apply {
                update(type.toByteArray())
                update(data)
            }
            return ByteBuffer.allocate(12 + data.size).putInt(data.size).put(type.toByteArray()).put(data).putInt(crc.value.toInt()).array()
        }
        val header = ByteBuffer.allocate(13).putInt(width).putInt(height).put(8).put(6).put(0).put(0).put(0).array()
        val pixels = ByteArrayOutputStream().also { out -> DeflaterOutputStream(out).use { it.write(ByteArray(1 + width * 4)) } }
        val signature = byteArrayOf(-119, 80, 78, 71, 13, 10, 26, 10)
        return signature + chunk("IHDR", header) + chunk("IDAT", pixels.toByteArray()) + chunk("IEND", ByteArray(0))
    }

    @Test
    fun alphaStaysUnpremultiplied() {
        val bitmap = Bitmap.createBitmap(512, 512, Bitmap.Config.ARGB_8888)
        bitmap.setPremultiplied(false)
        bitmap.eraseColor(0x80C0A060.toInt())
        val png = ByteArrayOutputStream().also { bitmap.compress(Bitmap.CompressFormat.PNG, 100, it) }.toByteArray()
        assertEquals(0x80C0A060.toInt(), decoder.decode(png)!![0])
    }
}
