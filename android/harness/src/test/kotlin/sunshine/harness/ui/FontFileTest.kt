package sunshine.harness.ui

import java.nio.ByteBuffer
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** The font files' tables that steps 138 and 232 read: the names, the cmap, the weight and the style. */
class FontFileTest {
    /** A font file with the tables [tables] (tag → bytes), in the order given. */
    private fun sfnt(tables: List<Pair<String, ByteArray>>, version: Int = 0x00010000): ByteArray {
        val headerSize = 12 + 16 * tables.size
        val out = ByteBuffer.allocate(headerSize + tables.sumOf { it.second.size + 4 })
        out.putInt(version).putShort(tables.size.toShort()).putShort(0).putShort(0).putShort(0)
        var at = headerSize
        for ((tag, bytes) in tables) {
            out.put(tag.toByteArray(Charsets.ISO_8859_1)).putInt(0).putInt(at).putInt(bytes.size)
            at += bytes.size + 4
        }
        for ((_, bytes) in tables) out.put(bytes).putInt(0)
        return out.array()
    }

    /** A name table with records (platform, encoding, name id, text). */
    private fun name(vararg records: List<Any>): ByteArray {
        val strings = records.map { r ->
            val text = r[3] as String
            if (r[0] == 1) text.toByteArray(Charsets.ISO_8859_1) else text.toByteArray(Charsets.UTF_16BE)
        }
        val storage = 6 + 12 * records.size
        val out = ByteBuffer.allocate(storage + strings.sumOf { it.size })
        out.putShort(0).putShort(records.size.toShort()).putShort(storage.toShort())
        var offset = 0
        for ((i, r) in records.withIndex()) {
            out.putShort((r[0] as Int).toShort()).putShort((r[1] as Int).toShort()).putShort(0x409).putShort((r[2] as Int).toShort())
            out.putShort(strings[i].size.toShort()).putShort(offset.toShort())
            offset += strings[i].size
        }
        for (s in strings) out.put(s)
        return out.array()
    }

    /**
     * A cmap with a format 4 subtable (platform 3, encoding 1) for 0x20 to 0x7E by delta and 0xE9 by
     * the glyph array (and 0xEA to glyph 0, which maps nothing), and a format 12 subtable
     * (platform 3, encoding 10) for U+1F600 to U+1F601.
     */
    private fun cmap(): ByteArray {
        val segments = 3
        val f4 = ByteBuffer.allocate(16 + 8 * segments + 4)
        f4.putShort(4).putShort(f4.capacity().toShort()).putShort(0).putShort((2 * segments).toShort()).putShort(0).putShort(0).putShort(0)
        f4.putShort(0x7E).putShort(0xEA).putShort(0xFFFF.toShort()) // ends
        f4.putShort(0) // pad
        f4.putShort(0x20).putShort(0xE9).putShort(0xFFFF.toShort()) // starts
        f4.putShort((3 - 0x20).toShort()).putShort(0).putShort(1) // deltas
        // Range offsets: from each entry to the glyph array, which follows the last one.
        f4.putShort(0).putShort(4).putShort(0)
        f4.putShort(200).putShort(0) // the glyphs of 0xE9 and 0xEA
        val f12 = ByteBuffer.allocate(16 + 12)
        f12.putShort(12).putShort(0).putInt(28).putInt(0).putInt(1)
        f12.putInt(0x1F600).putInt(0x1F601).putInt(300)
        val header = 4 + 8 * 2
        val out = ByteBuffer.allocate(header + f4.capacity() + f12.capacity())
        out.putShort(0).putShort(2)
        out.putShort(3).putShort(1).putInt(header)
        out.putShort(3).putShort(10).putInt(header + f4.capacity())
        out.put(f4.array()).put(f12.array())
        return out.array()
    }

    private fun os2(weight: Int, italic: Boolean): ByteArray {
        val out = ByteBuffer.allocate(96)
        out.putShort(4, weight.toShort())
        out.putShort(62, (if (italic) 1 else 0x40).toShort())
        return out.array()
    }

    private fun fvar(min: Float, max: Float): ByteArray {
        val out = ByteBuffer.allocate(16 + 20)
        out.putShort(1).putShort(0).putShort(16).putShort(2).putShort(1).putShort(20).putShort(0).putShort(0)
        out.put(
            "wght".toByteArray()
        ).putInt((min * 65536).toInt()).putInt(400 * 65536).putInt((max * 65536).toInt()).putShort(0).putShort(256)
        return out.array()
    }

    private val font = FontFile.read(
        sfnt(
            listOf(
                "OS/2" to os2(700, true),
                "cmap" to cmap(),
                "name" to
                    name(
                        listOf(3, 1, 1, "Test Sans Bold"),
                        listOf(3, 1, 16, "Test Sans"),
                        listOf(1, 0, 1, "Test Mac"),
                        listOf(3, 1, 4, "Test Sans Bold Italic")
                    )
            )
        )
    )

    @Test
    fun theFamiliesAreTheNamesOfRecords1And16And21() {
        assertEquals(listOf("Test Sans Bold", "Test Sans", "Test Mac"), font.families)
        assertEquals("Test Sans Bold Italic", font.fullName)
    }

    @Test
    fun theCharactersAreThoseThatTheUnicodeSubtablesMapToAGlyph() {
        assertTrue(font.hasGlyph('A'.code))
        assertTrue(font.hasGlyph(' '.code))
        assertTrue(font.hasGlyph('~'.code))
        assertTrue(font.hasGlyph(0xE9))
        assertFalse("mapped to glyph 0", font.hasGlyph(0xEA))
        assertFalse(font.hasGlyph(0x7F))
        assertTrue(font.hasGlyph(0x1F600))
        assertTrue(font.hasGlyph(0x1F601))
        assertFalse(font.hasGlyph(0x1F602))
        assertEquals(95 + 1 + 2, font.characters.size)
    }

    @Test
    fun theWeightAndTheStyleComeFromOs2() {
        assertEquals(700, font.weight)
        assertTrue(font.italic)
        assertNull(font.weightAxis)
    }

    @Test
    fun aVariableFontHasItsWeightAxis() {
        val variable = FontFile.read(sfnt(listOf("fvar" to fvar(100f, 900f), "name" to name(listOf(0, 3, 1, "Var")))))
        assertEquals(100f..900f, variable.weightAxis)
        assertEquals(400, variable.weight)
        assertFalse(variable.italic)
        assertEquals(listOf("Var"), variable.families)
        assertTrue(variable.characters.isEmpty())
    }

    @Test
    fun otherFilesAreNoFonts() {
        assertTrue(FontFile.isFont(sfnt(emptyList(), version = 0x4F54544F)))
        assertFalse(FontFile.isFont("<?xml version=\"1.0\"?>".toByteArray()))
        assertFalse(FontFile.isFont(ByteArray(4)))
        try {
            FontFile.read("<font-family></font-family>".toByteArray())
            throw AssertionError("an XML file was read as a font")
        } catch (e: FontFile.NotAFont) {
            assertTrue(e.message!!.contains("3C 66 6F 6E"))
        }
    }
}
