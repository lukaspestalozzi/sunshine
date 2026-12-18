package sunshine.harness.world

import java.io.ByteArrayOutputStream
import java.util.PriorityQueue
import java.util.concurrent.ConcurrentHashMap
import kotlin.math.roundToLong

/**
 * The harness's own lossless WebP writer (design D5.4): the elevation tiles that the simulated
 * server sends are drawn by the harness and encoded here, never by the app's code. A VP8L
 * bitstream (RFC 9649) without transforms, without a colour cache and without meta prefix codes:
 * every pixel is either a literal (green, red, blue and alpha through their own canonical prefix
 * codes) or a backward reference that repeats the pixel to the left or the row above (distance
 * codes 2 and 1 of RFC 9649 4.2.2), which keeps the tiles of synthetic terrain, whose heights
 * often stay the same along a row or a column, small. Every value is kept exactly: there is no
 * loss, no colour conversion and no premultiplied alpha, so the app's decoder reads back each
 * pixel as given (TERR-1: the heights at 1/256 m).
 *
 * A uniform tile is encoded once per colour ([uniformTile]) and reused: its five prefix codes each
 * hold one symbol, so that every pixel takes no bits. Unit tests decode the writer's tiles with the
 * app's decoder (`PlatformDecoder`) and compare every pixel.
 */
object WebpWriter {
    /** VP8L holds 1 to 16384 px a side. */
    const val MAX_SIDE = 16384

    /** The side of an elevation tile (SRC-1). */
    const val TILE_PX = 512

    private val uniformTiles = ConcurrentHashMap<Int, ByteArray>()

    /**
     * The elevation tile of 512 × 512 px in the one colour [argb], encoded once per colour and then
     * reused for every key (design D5.4). The array is shared: nobody may change it.
     */
    fun uniformTile(argb: Int): ByteArray = uniformTiles.computeIfAbsent(argb) { uniform(TILE_PX, TILE_PX, it) }

    /** A tile of [width] × [height] px in one colour [argb] (`0xAARRGGBB`). */
    fun uniform(width: Int, height: Int, argb: Int): ByteArray {
        require(width in 1..MAX_SIDE && height in 1..MAX_SIDE) { "VP8L holds 1 to $MAX_SIDE px a side" }
        val bits = BitWriter(64)
        header(bits, width, height, argb ushr 24 != 0xFF)
        // The five prefix codes, in the order green, red, blue, alpha, distance: one symbol each.
        simpleCode(bits, argb shr 8 and 0xFF)
        simpleCode(bits, argb shr 16 and 0xFF)
        simpleCode(bits, argb and 0xFF)
        simpleCode(bits, argb ushr 24)
        simpleCode(bits, 0)
        // Every pixel is the literal of those codes, of zero bits each.
        return riff(bits.bytes())
    }

    /**
     * The image of [width] × [height] px whose pixels are [argb] (`0xAARRGGBB`, row by row from the
     * top left), as a lossless WebP that decodes to exactly these pixels.
     */
    fun encode(width: Int, height: Int, argb: IntArray): ByteArray {
        require(width in 1..MAX_SIDE && height in 1..MAX_SIDE) { "VP8L holds 1 to $MAX_SIDE px a side" }
        require(argb.size == width * height) { "${argb.size} pixels for an image of $width × $height px" }
        val first = argb[0]
        if (argb.all { it == first }) return uniform(width, height, first)
        val tokens = tokenize(width, argb)
        // The histograms of the five alphabets.
        val green = IntArray(GREEN_ALPHABET)
        val red = IntArray(256)
        val blue = IntArray(256)
        val alpha = IntArray(256)
        val distance = IntArray(DISTANCE_ALPHABET)
        for (t in 0 until tokens.size) {
            val length = tokens.length[t]
            val v = tokens.value[t]
            if (length == 0) {
                green[v shr 8 and 0xFF]++
                red[v shr 16 and 0xFF]++
                blue[v and 0xFF]++
                alpha[v ushr 24]++
            } else {
                green[256 + Prefix.symbol(length)]++
                distance[Prefix.symbol(v)]++
            }
        }
        val codes = listOf(green, red, blue, alpha, distance).map { PrefixCode.of(it, MAX_CODE_LENGTH) }
        val bits = BitWriter(argb.size * 3 + 1024)
        header(bits, width, height, argb.any { it ushr 24 != 0xFF })
        codes.forEach { it.writeTo(bits) }
        val (g, r, b, a, d) = codes
        for (t in 0 until tokens.size) {
            val length = tokens.length[t]
            val v = tokens.value[t]
            if (length == 0) {
                g.put(bits, v shr 8 and 0xFF)
                r.put(bits, v shr 16 and 0xFF)
                b.put(bits, v and 0xFF)
                a.put(bits, v ushr 24)
            } else {
                g.put(bits, 256 + Prefix.symbol(length))
                Prefix.putExtra(bits, length)
                d.put(bits, Prefix.symbol(v))
                Prefix.putExtra(bits, v)
            }
        }
        return riff(bits.bytes())
    }

    /** The signature and the image header: size, the alpha hint, version 0; then no transform, no colour cache, no meta codes. */
    private fun header(bits: BitWriter, width: Int, height: Int, alphaUsed: Boolean) {
        bits.write(0x2F, 8) // the VP8L signature
        bits.write(width - 1, 14)
        bits.write(height - 1, 14)
        bits.write(if (alphaUsed) 1 else 0, 1) // alpha_is_used: a hint only
        bits.write(0, 3) // version 0
        bits.write(0, 1) // no transform
        bits.write(0, 1) // no colour cache
        bits.write(0, 1) // no meta prefix codes
    }

    private fun riff(data: ByteArray): ByteArray {
        val out = ByteArrayOutputStream(data.size + 21)
        out.write("RIFF".toByteArray(Charsets.US_ASCII))
        val padded = data.size + (data.size and 1)
        out.write(le32(4 + 8 + padded))
        out.write("WEBP".toByteArray(Charsets.US_ASCII))
        out.write("VP8L".toByteArray(Charsets.US_ASCII))
        out.write(le32(data.size))
        out.write(data)
        if (data.size and 1 == 1) out.write(0)
        return out.toByteArray()
    }

    /** A simple prefix code of one symbol below 256 (RFC 9649 3.7.2.1.1): it takes no bits. */
    private fun simpleCode(bits: BitWriter, symbol: Int) {
        bits.write(1, 1) // simple code
        bits.write(0, 1) // one symbol
        if (symbol < 2) {
            bits.write(0, 1) // the symbol in 1 bit
            bits.write(symbol, 1)
        } else {
            bits.write(1, 1) // the symbol in 8 bits
            bits.write(symbol, 8)
        }
    }

    private fun le32(v: Int) = byteArrayOf(v.toByte(), (v ushr 8).toByte(), (v ushr 16).toByte(), (v ushr 24).toByte())

    /** The pixels as literals and backward references, in scan order. */
    private class Tokens(capacity: Int) {
        /** 0 for a literal, else the length of the backward reference. */
        var length = IntArray(capacity)

        /** The literal's ARGB, or the reference's distance code (RFC 9649 4.2.2). */
        var value = IntArray(capacity)
        var size = 0

        fun add(l: Int, v: Int) {
            if (size == length.size) {
                length = length.copyOf(size * 2)
                value = value.copyOf(size * 2)
            }
            length[size] = l
            value[size] = v
            size++
        }
    }

    /**
     * Greedy: at each pixel, the longer of the runs that repeat the pixel to the left (distance code
     * 2, distance 1) or the row above (distance code 1, distance [width]), when it is at least
     * [MIN_RUN] pixels; else a literal. A reference copies pixel by pixel, so a run may overlap
     * what it copies.
     */
    private fun tokenize(width: Int, px: IntArray): Tokens {
        val n = px.size
        val tokens = Tokens(maxOf(16, n / 8))
        var i = 0
        while (i < n) {
            var best = 0
            var code = 0
            if (i >= 1) {
                var k = 0
                while (i + k < n && k < MAX_LENGTH && px[i + k] == px[i + k - 1]) k++
                if (k > best) {
                    best = k
                    code = 2
                }
            }
            if (i >= width) {
                var k = 0
                while (i + k < n && k < MAX_LENGTH && px[i + k] == px[i + k - width]) k++
                if (k > best) {
                    best = k
                    code = 1
                }
            }
            if (best >= MIN_RUN) {
                tokens.add(best, code)
                i += best
            } else {
                tokens.add(0, px[i])
                i++
            }
        }
        return tokens
    }

    /**
     * The prefix coding of lengths and distance codes (RFC 9649 4.2.2): a value v ≥ 1 is a symbol
     * and extra bits; symbols 0 to 3 stand for 1 to 4 without extra bits.
     */
    internal object Prefix {
        fun symbol(value: Int): Int {
            val v = value - 1
            if (v < 4) return v
            val high = 31 - Integer.numberOfLeadingZeros(v)
            val second = v shr (high - 1) and 1
            return 2 * high + second
        }

        fun extraBits(value: Int): Int {
            val s = symbol(value)
            return if (s < 4) 0 else (s - 2) shr 1
        }

        fun putExtra(bits: BitWriter, value: Int) {
            val count = extraBits(value)
            if (count > 0) bits.write((value - 1) and ((1 shl count) - 1), count)
        }

        /** The value of [symbol] with [extra] (the decoder's side, for the unit tests). */
        fun value(symbol: Int, extra: Int): Int {
            if (symbol < 4) return symbol + 1
            val count = (symbol - 2) shr 1
            val offset = (2 + (symbol and 1)) shl count
            return offset + extra + 1
        }
    }

    /**
     * A canonical prefix code over one alphabet (RFC 9649 3.7.2.1), from the symbols' counts, with
     * codes of at most [maxLength] bits. A code of one used symbol is written as a simple code
     * where the symbol fits 8 bits, else as a normal code of that one length; either way the
     * decoder reads that symbol with no bits (RFC 9649 3.7.2.1.2). An alphabet that no pixel uses
     * is written as the one symbol 0.
     */
    internal class PrefixCode private constructor(val lengths: IntArray, private val single: Int?) {
        private val codes = canonical(lengths)

        fun put(bits: BitWriter, symbol: Int) {
            if (single != null) {
                check(symbol == single) { "the symbol $symbol is not in the code" }
                return
            }
            val length = lengths[symbol]
            check(length > 0) { "the symbol $symbol is not in the code" }
            bits.write(codes[symbol], length)
        }

        fun writeTo(bits: BitWriter) {
            if (single != null && single < 256) {
                simpleCode(bits, single)
                return
            }
            bits.write(0, 1) // a normal code
            writeLengths(bits, lengths)
        }

        companion object {
            fun of(counts: IntArray, maxLength: Int): PrefixCode {
                val used = counts.indices.filter { counts[it] > 0 }
                if (used.isEmpty()) return PrefixCode(IntArray(counts.size).also { it[0] = 1 }, 0)
                if (used.size == 1) return PrefixCode(IntArray(counts.size).also { it[used[0]] = 1 }, used[0])
                return PrefixCode(huffmanLengths(counts, maxLength), null)
            }

            /**
             * The canonical codes (as DEFLATE assigns them: shorter codes first, then by symbol),
             * bit-reversed, since VP8L packs bits from the least significant and a code from its
             * first bit.
             */
            fun canonical(lengths: IntArray): IntArray {
                val max = lengths.maxOrNull() ?: 0
                val count = IntArray(max + 2)
                for (l in lengths) if (l > 0) count[l]++
                val next = IntArray(max + 2)
                var code = 0
                for (bits in 1..max) {
                    code = (code + count[bits - 1]) shl 1
                    next[bits] = code
                }
                val codes = IntArray(lengths.size)
                for (s in lengths.indices) {
                    val l = lengths[s]
                    if (l == 0) continue
                    codes[s] = reverse(next[l]++, l)
                }
                return codes
            }

            private fun reverse(code: Int, length: Int): Int {
                var r = 0
                for (i in 0 until length) r = r or ((code shr i and 1) shl (length - 1 - i))
                return r
            }

            /**
             * Huffman's code lengths, at most [maxLength]: the counts are raised to a floor that
             * doubles until the longest code fits (as libwebp does). Ties are broken by symbol, so
             * that the same pixels always give the same bytes.
             */
            fun huffmanLengths(counts: IntArray, maxLength: Int): IntArray {
                var floor = 1L
                while (true) {
                    val lengths = huffman(counts, floor)
                    if (lengths.max() <= maxLength) return lengths
                    floor *= 2
                }
            }

            private class Node(val weight: Long, val order: Int, val symbol: Int, val left: Node?, val right: Node?)

            private fun huffman(counts: IntArray, floor: Long): IntArray {
                val queue = PriorityQueue<Node>(compareBy<Node>({ it.weight }, { it.order }))
                var order = 0
                for (s in counts.indices) if (counts[s] > 0) queue.add(Node(maxOf(counts[s].toLong(), floor), order++, s, null, null))
                while (queue.size > 1) {
                    val a = queue.poll()
                    val b = queue.poll()
                    queue.add(Node(a.weight + b.weight, order++, -1, a, b))
                }
                val lengths = IntArray(counts.size)
                fun walk(node: Node, depth: Int) {
                    if (node.symbol >= 0) {
                        lengths[node.symbol] = depth
                    } else {
                        walk(node.left!!, depth + 1)
                        walk(node.right!!, depth + 1)
                    }
                }
                walk(queue.poll(), 0)
                return lengths
            }

            /**
             * The code lengths of a normal code (RFC 9649 3.7.2.1.2): through the code length code,
             * with 16 (repeat the last non-zero length 3 to 6 times), 17 (3 to 10 zeros) and 18 (11
             * to 138 zeros); `max_symbol` is not used, so every length is written.
             */
            private fun writeLengths(bits: BitWriter, lengths: IntArray) {
                val symbols = ArrayList<Int>()
                val extras = ArrayList<Int>()
                var i = 0
                while (i < lengths.size) {
                    val l = lengths[i]
                    var run = 1
                    while (i + run < lengths.size && lengths[i + run] == l) run++
                    i += run
                    if (l == 0) {
                        while (run >= 11) {
                            val k = minOf(run, 138)
                            symbols.add(18)
                            extras.add(k - 11)
                            run -= k
                        }
                        if (run >= 3) {
                            symbols.add(17)
                            extras.add(run - 3)
                            run = 0
                        }
                        repeat(run) {
                            symbols.add(0)
                            extras.add(0)
                        }
                    } else {
                        symbols.add(l)
                        extras.add(0)
                        run--
                        while (run >= 3) {
                            val k = minOf(run, 6)
                            symbols.add(16)
                            extras.add(k - 3)
                            run -= k
                        }
                        repeat(run) {
                            symbols.add(l)
                            extras.add(0)
                        }
                    }
                }
                val counts = IntArray(CODE_LENGTH_CODES)
                for (s in symbols) counts[s]++
                val lengthCode = of(counts, MAX_CODE_LENGTH_CODE_LENGTH)
                val codeLengths = lengthCode.lengths
                var written = CODE_LENGTH_ORDER.size
                while (written > 4 && codeLengths[CODE_LENGTH_ORDER[written - 1]] == 0) written--
                bits.write(written - 4, 4)
                for (k in 0 until written) bits.write(codeLengths[CODE_LENGTH_ORDER[k]], 3)
                bits.write(0, 1) // max_symbol: the whole alphabet
                for (k in symbols.indices) {
                    val s = symbols[k]
                    lengthCode.put(bits, s)
                    when (s) {
                        16 -> bits.write(extras[k], 2)
                        17 -> bits.write(extras[k], 3)
                        18 -> bits.write(extras[k], 7)
                    }
                }
            }
        }
    }

    /** Bits, least significant first, as VP8L reads them. */
    internal class BitWriter(initial: Int) {
        private var out = ByteArray(maxOf(16, initial))
        private var size = 0
        private var acc = 0L
        private var used = 0

        /** Writes the [count] (0 to 32) low bits of [value]. */
        fun write(value: Int, count: Int) {
            if (count == 0) return
            acc = acc or ((value.toLong() and ((1L shl count) - 1)) shl used)
            used += count
            while (used >= 8) {
                put((acc and 0xFF).toInt())
                acc = acc ushr 8
                used -= 8
            }
        }

        private fun put(b: Int) {
            if (size == out.size) out = out.copyOf(size * 2)
            out[size++] = b.toByte()
        }

        fun bytes(): ByteArray {
            if (used > 0) {
                put((acc and 0xFF).toInt())
                acc = 0
                used = 0
            }
            return out.copyOf(size)
        }
    }

    private const val GREEN_ALPHABET = 256 + 24
    private const val DISTANCE_ALPHABET = 40
    private const val MAX_CODE_LENGTH = 15
    private const val MAX_CODE_LENGTH_CODE_LENGTH = 7
    private const val CODE_LENGTH_CODES = 19

    /** The longest backward reference (RFC 9649 4.2.2). */
    private const val MAX_LENGTH = 4096

    /** The shortest run worth a reference. */
    private const val MIN_RUN = 3
    private val CODE_LENGTH_ORDER = intArrayOf(17, 18, 0, 1, 2, 3, 4, 5, 16, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15)
}

/**
 * Terrarium encoding (TERR-1), the harness's own: a height h in metres is the colour with
 * R × 256 + G + B / 256 − 32768 = h, B in steps of 1/256 m (STEPS.md 4.3: rounded to the nearest).
 */
object Terrarium {
    /** The lowest height that Terrarium holds, in m. */
    const val MIN_M = -32768.0

    /** The highest height that Terrarium holds, in m: 65535 + 255/256 − 32768. */
    const val MAX_M = 32767.99609375

    /** Whether [heightM], rounded to 1/256 m, can be encoded. */
    fun holds(heightM: Double): Boolean {
        if (heightM.isNaN()) return false
        val v = ((heightM + 32768.0) * 256.0).roundToLong()
        return v in 0..0xFFFFFF
    }

    /** The opaque colour (`0xFFRRGGBB`) of [heightM], rounded to the nearest 1/256 m. */
    fun argb(heightM: Double): Int {
        require(holds(heightM)) { "Terrarium holds $MIN_M m to $MAX_M m, not $heightM m" }
        val v = ((heightM + 32768.0) * 256.0).roundToLong().toInt()
        return (0xFF shl 24) or v
    }

    /** The height of a colour (`0x..RRGGBB`). */
    fun height(argb: Int): Double = (argb shr 16 and 0xFF) * 256.0 + (argb shr 8 and 0xFF) + (argb and 0xFF) / 256.0 - 32768.0
}
