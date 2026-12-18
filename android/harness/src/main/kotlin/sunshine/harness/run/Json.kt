package sunshine.harness.run

/**
 * A small JSON reader and writer of the harness's own (RFC 8259), so that the compiled scenarios
 * and the report parts read and write the same way on the JVM and on a device, and no library
 * stands between the shared tools' files and the runner. Values are Kotlin's: `null`, `Boolean`,
 * `Double` or `Long` for numbers (a number without a fraction or exponent that fits in a `Long`
 * is a `Long`), `String`, `List<Any?>` and `Map<String, Any?>` (in the order of the text).
 */
object Json {
    /** Parses a whole JSON text; throws [JsonError] with the offset of the problem. */
    fun parse(text: String): Any? {
        val reader = Reader(text)
        reader.space()
        val value = reader.value()
        reader.space()
        if (!reader.atEnd()) throw JsonError("unexpected text after the value", reader.pos)
        return value
    }

    /** Writes a value as JSON text: maps in their order, numbers as Kotlin writes them, strings escaped. */
    fun write(value: Any?, indent: Int = 0): String = StringBuilder().also { write(value, it, indent, 0) }.toString()

    private fun write(value: Any?, out: StringBuilder, indent: Int, depth: Int) {
        fun newline(level: Int) {
            if (indent > 0) {
                out.append('\n')
                repeat(level * indent) { out.append(' ') }
            }
        }
        when (value) {
            null -> out.append("null")

            is Boolean -> out.append(value)

            is Int, is Long, is Short, is Byte -> out.append(value.toString())

            is Double -> number(value, out)

            is Float -> number(value.toDouble(), out)

            is String -> string(value, out)

            is Map<*, *> -> {
                out.append('{')
                var first = true
                for ((k, v) in value) {
                    if (!first) out.append(',')
                    first = false
                    newline(depth + 1)
                    string(k as? String ?: throw IllegalArgumentException("a JSON object's key is a string, found $k"), out)
                    out.append(if (indent > 0) ": " else ":")
                    write(v, out, indent, depth + 1)
                }
                if (!first) newline(depth)
                out.append('}')
            }

            is Iterable<*> -> {
                out.append('[')
                var first = true
                for (v in value) {
                    if (!first) out.append(',')
                    first = false
                    newline(depth + 1)
                    write(v, out, indent, depth + 1)
                }
                if (!first) newline(depth)
                out.append(']')
            }

            is Array<*> -> write(value.toList(), out, indent, depth)

            else -> throw IllegalArgumentException("no JSON for ${value::class.java.name}")
        }
    }

    private fun number(value: Double, out: StringBuilder) {
        require(value.isFinite()) { "JSON has no $value" }
        if (value == Math.rint(value) && kotlin.math.abs(value) < 1e15) out.append(value.toLong()) else out.append(value.toString())
    }

    private fun string(value: String, out: StringBuilder) {
        out.append('"')
        for (c in value) {
            when (c) {
                '"' -> out.append("\\\"")
                '\\' -> out.append("\\\\")
                '\n' -> out.append("\\n")
                '\r' -> out.append("\\r")
                '\t' -> out.append("\\t")
                '\b' -> out.append("\\b")
                '\u000C' -> out.append("\\f")
                else -> if (c < ' ') out.append(String.format(java.util.Locale.ROOT, "\\u%04x", c.code)) else out.append(c)
            }
        }
        out.append('"')
    }

    private class Reader(val text: String) {
        var pos = 0

        fun atEnd() = pos >= text.length

        fun space() {
            while (pos < text.length && text[pos] in " \t\r\n") pos++
        }

        fun value(): Any? {
            if (atEnd()) throw JsonError("a value is missing", pos)
            return when (val c = text[pos]) {
                '{' -> obj()
                '[' -> array()
                '"' -> string()
                't' -> word("true", true)
                'f' -> word("false", false)
                'n' -> word("null", null)
                else -> if (c == '-' || c in '0'..'9') number() else throw JsonError("unexpected '$c'", pos)
            }
        }

        private fun word(w: String, v: Any?): Any? {
            if (!text.startsWith(w, pos)) throw JsonError("expected $w", pos)
            pos += w.length
            return v
        }

        private fun obj(): Map<String, Any?> {
            pos++
            val out = LinkedHashMap<String, Any?>()
            space()
            if (text.getOrNull(pos) == '}') {
                pos++
                return out
            }
            while (true) {
                space()
                if (text.getOrNull(pos) != '"') throw JsonError("expected a key", pos)
                val key = string()
                space()
                if (text.getOrNull(pos) != ':') throw JsonError("expected ':'", pos)
                pos++
                space()
                if (out.containsKey(key)) throw JsonError("the key \"$key\" twice", pos)
                out[key] = value()
                space()
                when (text.getOrNull(pos)) {
                    ',' -> pos++

                    '}' -> {
                        pos++
                        return out
                    }

                    else -> throw JsonError("expected ',' or '}'", pos)
                }
            }
        }

        private fun array(): List<Any?> {
            pos++
            val out = ArrayList<Any?>()
            space()
            if (text.getOrNull(pos) == ']') {
                pos++
                return out
            }
            while (true) {
                space()
                out.add(value())
                space()
                when (text.getOrNull(pos)) {
                    ',' -> pos++

                    ']' -> {
                        pos++
                        return out
                    }

                    else -> throw JsonError("expected ',' or ']'", pos)
                }
            }
        }

        private fun string(): String {
            pos++
            val out = StringBuilder()
            while (true) {
                if (atEnd()) throw JsonError("a string without its end", pos)
                val c = text[pos++]
                when {
                    c == '"' -> return out.toString()

                    c == '\\' -> {
                        if (atEnd()) throw JsonError("an escape without its character", pos)
                        when (val e = text[pos++]) {
                            '"' -> out.append('"')

                            '\\' -> out.append('\\')

                            '/' -> out.append('/')

                            'b' -> out.append('\b')

                            'f' -> out.append('\u000C')

                            'n' -> out.append('\n')

                            'r' -> out.append('\r')

                            't' -> out.append('\t')

                            'u' -> {
                                if (pos + 4 > text.length) throw JsonError("a short \\u escape", pos)
                                val hex = text.substring(pos, pos + 4)
                                out.append(hex.toIntOrNull(16)?.toChar() ?: throw JsonError("a bad \\u escape", pos))
                                pos += 4
                            }

                            else -> throw JsonError("an unknown escape \\$e", pos - 1)
                        }
                    }

                    c < ' ' -> throw JsonError("a control character in a string", pos - 1)

                    else -> out.append(c)
                }
            }
        }

        private fun number(): Any {
            val start = pos
            if (text[pos] == '-') pos++
            while (pos < text.length && text[pos] in '0'..'9') pos++
            var integral = true
            if (pos < text.length && text[pos] == '.') {
                integral = false
                pos++
                while (pos < text.length && text[pos] in '0'..'9') pos++
            }
            if (pos < text.length && (text[pos] == 'e' || text[pos] == 'E')) {
                integral = false
                pos++
                if (pos < text.length && (text[pos] == '+' || text[pos] == '-')) pos++
                while (pos < text.length && text[pos] in '0'..'9') pos++
            }
            val s = text.substring(start, pos)
            if (s == "-" || s.isEmpty()) throw JsonError("a bad number", start)
            if (integral) s.toLongOrNull()?.let { return it }
            return s.toDoubleOrNull() ?: throw JsonError("a bad number \"$s\"", start)
        }
    }
}

/** A JSON text that cannot be read, with the offset of the problem. */
class JsonError(message: String, val offset: Int) : IllegalArgumentException("$message at offset $offset")

/** Typed reading of a parsed JSON object, with messages that name the field. */
class JsonObject(private val map: Map<String, Any?>, private val where: String) {
    fun has(key: String) = map.containsKey(key) && map[key] != null

    /** The object's keys, in their order. */
    fun keys(): Set<String> = map.keys

    /** The object as it was parsed. */
    fun toMap(): Map<String, Any?> = map

    fun string(key: String): String = map[key] as? String ?: throw bad(key, "a string")

    fun stringOrNull(key: String): String? = map[key]?.let { it as? String ?: throw bad(key, "a string or null") }

    fun long(key: String): Long = (map[key] as? Long) ?: throw bad(key, "a whole number")

    fun int(key: String): Int = long(key).toInt()

    fun boolean(key: String): Boolean = map[key] as? Boolean ?: throw bad(key, "true or false")

    fun list(key: String): List<Any?> = map[key] as? List<Any?> ?: throw bad(key, "a list")

    fun listOrNull(key: String): List<Any?>? = map[key]?.let { it as? List<Any?> ?: throw bad(key, "a list or null") }

    fun obj(key: String): JsonObject = JsonObject(map[key] as? Map<String, Any?> ?: throw bad(key, "an object"), "$where.$key")

    fun objects(key: String): List<JsonObject> = list(key).mapIndexed { i, v ->
        JsonObject(v as? Map<String, Any?> ?: throw IllegalArgumentException("$where.$key[$i] is not an object"), "$where.$key[$i]")
    }

    fun raw(key: String): Any? = map[key]

    private fun bad(key: String, what: String) = IllegalArgumentException("$where.$key must be $what, found ${map[key]}")

    companion object {
        fun of(value: Any?, where: String): JsonObject =
            JsonObject(value as? Map<String, Any?> ?: throw IllegalArgumentException("$where is not an object"), where)
    }
}
