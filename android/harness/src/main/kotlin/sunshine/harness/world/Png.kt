package sunshine.harness.world

import java.io.ByteArrayOutputStream
import java.util.zip.CRC32
import java.util.zip.Deflater

/**
 * The harness's own PNG writer for the map tiles that the simulated server sends (STEPS.md 4.1:
 * an opaque white PNG of 256 × 256 px by default). Truecolour without alpha, 8 bits a channel,
 * no filter, one zlib stream: what any PNG decoder reads. It uses nothing of the app.
 */
object Png {
    private val SIGNATURE = byteArrayOf(0x89.toByte(), 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A)

    /** A tile of [width] × [height] px in one colour [rgb] (`0xRRGGBB`). */
    fun uniform(width: Int, height: Int, rgb: Int): ByteArray = encode(width, height) { _, _ -> rgb }

    /** A tile whose pixel (x, y) has the colour [pixel] gives (`0xRRGGBB`). */
    fun encode(width: Int, height: Int, pixel: (x: Int, y: Int) -> Int): ByteArray {
        require(width > 0 && height > 0) { "a PNG has pixels" }
        val raw = ByteArray(height * (1 + 3 * width))
        var i = 0
        for (y in 0 until height) {
            raw[i++] = 0 // filter: none
            for (x in 0 until width) {
                val c = pixel(x, y)
                raw[i++] = (c shr 16 and 0xFF).toByte()
                raw[i++] = (c shr 8 and 0xFF).toByte()
                raw[i++] = (c and 0xFF).toByte()
            }
        }
        val out = ByteArrayOutputStream()
        out.write(SIGNATURE)
        val header = ByteArrayOutputStream()
        header.write(int32(width))
        header.write(int32(height))
        header.write(byteArrayOf(8, 2, 0, 0, 0)) // 8 bits, truecolour, deflate, adaptive filtering, no interlace
        chunk(out, "IHDR", header.toByteArray())
        chunk(out, "IDAT", deflate(raw))
        chunk(out, "IEND", ByteArray(0))
        return out.toByteArray()
    }

    private fun deflate(data: ByteArray): ByteArray {
        val deflater = Deflater(Deflater.BEST_COMPRESSION)
        try {
            deflater.setInput(data)
            deflater.finish()
            val out = ByteArrayOutputStream()
            val buffer = ByteArray(8192)
            while (!deflater.finished()) {
                val n = deflater.deflate(buffer)
                out.write(buffer, 0, n)
            }
            return out.toByteArray()
        } finally {
            deflater.end()
        }
    }

    private fun chunk(out: ByteArrayOutputStream, type: String, data: ByteArray) {
        val typeBytes = type.toByteArray(Charsets.US_ASCII)
        out.write(int32(data.size))
        out.write(typeBytes)
        out.write(data)
        val crc = CRC32()
        crc.update(typeBytes)
        crc.update(data)
        out.write(int32(crc.value.toInt()))
    }

    private fun int32(v: Int) = byteArrayOf((v ushr 24).toByte(), (v ushr 16).toByte(), (v ushr 8).toByte(), v.toByte())
}
