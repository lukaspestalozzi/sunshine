package sunshine.harness.ui

import java.nio.ByteBuffer
import java.nio.charset.Charset

/**
 * A font file as the harness reads it (steps 138 and 232; LOOK-2): its family names, the
 * characters that its `cmap` maps to a glyph of its own, its weight and slant, and whether it is
 * a variable font with a weight axis. TrueType and OpenType files (`0x00010000`, `true`, `OTTO`)
 * and the first font of a collection (`ttcf`). The harness's own reader, so that a check of the
 * app's fonts does not rest on the platform's font code.
 *
 * - **Family names**: the `name` table's records 1 (family), 16 (typographic family) and 21 (WWS
 *   family), in the Windows Unicode encodings (platform 3, encodings 0, 1, 10), Unicode (platform
 *   0) and Mac Roman (platform 1, encoding 0).
 * - **Glyphs**: the `cmap` subtables of formats 4 and 12 of the Unicode encodings (platform 0, and
 *   platform 3 encodings 1 and 10); a character mapped to glyph 0 (`.notdef`) has no glyph.
 */
class FontFile private constructor(private val buf: ByteBuffer, private val base: Int) {
    private val tables = HashMap<String, Pair<Int, Int>>()

    init {
        val count = u16(base + 4)
        for (i in 0 until count) {
            val record = base + 12 + 16 * i
            val tag = String(ByteArray(4) { buf.get(record + it) }, Charsets.ISO_8859_1)
            tables[tag] = u32(record + 8).toInt() to u32(record + 12).toInt()
        }
    }

    /** The family names of the `name` table (records 1, 16 and 21), each once, in the order found. */
    val families: List<String> by lazy { names(setOf(1, 16, 21)) }

    /** The full name (record 4), or null. */
    val fullName: String? by lazy { names(setOf(4)).firstOrNull() }

    /** The characters (code points) that the font maps to a glyph of its own. */
    val characters: Set<Int> by lazy { readCmap() }

    /** The weight class of `OS/2` (100 to 900), 400 without the table. */
    val weight: Int by lazy { tables["OS/2"]?.let { u16(it.first + 4) } ?: 400 }

    /** Whether `OS/2` marks the font italic. */
    val italic: Boolean by lazy { tables["OS/2"]?.let { u16(it.first + 62) and 1 != 0 } ?: false }

    /** The range of the weight axis of a variable font (`fvar`'s `wght`), or null. */
    val weightAxis: ClosedFloatingPointRange<Float>? by lazy { readWeightAxis() }

    /** Whether the font maps [codePoint] to a glyph of its own. */
    fun hasGlyph(codePoint: Int): Boolean = codePoint in characters

    private fun names(ids: Set<Int>): List<String> {
        val (offset, _) = tables["name"] ?: return emptyList()
        val count = u16(offset + 2)
        val strings = offset + u16(offset + 4)
        val out = LinkedHashSet<String>()
        for (i in 0 until count) {
            val r = offset + 6 + 12 * i
            val platform = u16(r)
            val encoding = u16(r + 2)
            val nameId = u16(r + 6)
            if (nameId !in ids) continue
            val length = u16(r + 8)
            val at = strings + u16(r + 10)
            val bytes = ByteArray(length) { buf.get(at + it) }
            val text = when {
                platform == 3 && encoding in setOf(0, 1, 10) -> String(bytes, Charsets.UTF_16BE)
                platform == 0 -> String(bytes, Charsets.UTF_16BE)
                platform == 1 && encoding == 0 -> String(bytes, MAC_ROMAN)
                else -> continue
            }
            if (text.isNotBlank()) out += text
        }
        return out.toList()
    }

    private fun readCmap(): Set<Int> {
        val (offset, _) = tables["cmap"] ?: return emptySet()
        val count = u16(offset + 2)
        val out = HashSet<Int>()
        val seen = HashSet<Int>()
        for (i in 0 until count) {
            val r = offset + 4 + 8 * i
            val platform = u16(r)
            val encoding = u16(r + 2)
            val unicode = platform == 0 || (platform == 3 && (encoding == 1 || encoding == 10))
            if (!unicode) continue
            val sub = offset + u32(r + 4).toInt()
            if (!seen.add(sub)) continue
            when (u16(sub)) {
                4 -> format4(sub, out)
                12 -> format12(sub, out)
            }
        }
        return out
    }

    private fun format4(sub: Int, out: MutableSet<Int>) {
        val segments = u16(sub + 6) / 2
        val ends = sub + 14
        val starts = ends + 2 * segments + 2
        val deltas = starts + 2 * segments
        val rangeOffsets = deltas + 2 * segments
        for (s in 0 until segments) {
            val end = u16(ends + 2 * s)
            val start = u16(starts + 2 * s)
            val delta = u16(deltas + 2 * s)
            val rangeOffsetAt = rangeOffsets + 2 * s
            val rangeOffset = u16(rangeOffsetAt)
            if (start > end) continue
            for (c in start..end) {
                if (c == 0xFFFF) continue
                val glyph = if (rangeOffset == 0) {
                    (c + delta) and 0xFFFF
                } else {
                    val at = rangeOffsetAt + rangeOffset + 2 * (c - start)
                    val g = u16(at)
                    if (g == 0) 0 else (g + delta) and 0xFFFF
                }
                if (glyph != 0) out += c
            }
        }
    }

    private fun format12(sub: Int, out: MutableSet<Int>) {
        val groups = u32(sub + 12).toInt()
        for (g in 0 until groups) {
            val r = sub + 16 + 12 * g
            val start = u32(r).toInt()
            val end = u32(r + 4).toInt()
            val glyph = u32(r + 8)
            for (c in start..end) if (glyph + (c - start) != 0L) out += c
        }
    }

    private fun readWeightAxis(): ClosedFloatingPointRange<Float>? {
        val (offset, _) = tables["fvar"] ?: return null
        val axesAt = offset + u16(offset + 4)
        val count = u16(offset + 8)
        val size = u16(offset + 10)
        for (i in 0 until count) {
            val a = axesAt + size * i
            val tag = String(ByteArray(4) { buf.get(a + it) }, Charsets.ISO_8859_1)
            if (tag == "wght") return fixed(a + 4)..fixed(a + 12)
        }
        return null
    }

    private fun u16(at: Int): Int = buf.getShort(at).toInt() and 0xFFFF

    private fun u32(at: Int): Long = buf.getInt(at).toLong() and 0xFFFFFFFFL

    private fun fixed(at: Int): Float = buf.getInt(at) / 65536f

    /** A file that is no font the reader knows. */
    class NotAFont(message: String) : IllegalArgumentException(message)

    companion object {
        private val MAC_ROMAN: Charset = try {
            Charset.forName("x-MacRoman")
        } catch (e: Exception) {
            Charsets.ISO_8859_1
        }

        /** Whether [bytes] start like a font file that the reader knows. */
        fun isFont(bytes: ByteArray): Boolean {
            if (bytes.size < 12) return false
            val tag = ByteBuffer.wrap(bytes, 0, 4).int
            return tag == 0x00010000 || tag == TRUE || tag == OTTO || tag == TTCF
        }

        /** Reads [bytes]; the first font of a collection. */
        fun read(bytes: ByteArray): FontFile {
            if (!isFont(bytes)) {
                throw NotAFont(
                    "not a TrueType or OpenType font (it starts with ${bytes.take(4).joinToString(" ") {
                        "%02X".format(it)
                    }})"
                )
            }
            val buf = ByteBuffer.wrap(bytes)
            val base = if (buf.getInt(0) == TTCF) buf.getInt(12) else 0
            return try {
                FontFile(buf, base)
            } catch (e: IndexOutOfBoundsException) {
                throw NotAFont("its table directory is cut off")
            }
        }

        private const val TRUE = 0x74727565
        private const val OTTO = 0x4F54544F
        private const val TTCF = 0x74746366
    }
}
