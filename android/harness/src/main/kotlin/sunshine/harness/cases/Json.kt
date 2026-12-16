package sunshine.harness.cases

/**
 * A small JSON writer and reader for the case runner (design D6.1): the report part `cases`
 * (`docs/test-report.md`), the last part that `--failed` reads, and the listing of
 * `tools/spec/list.mjs`. Kotlin values map to JSON as: null, Boolean, Number (Int, Long, Double),
 * String, List, Map with String keys (in its own order). A Double that is not finite has no JSON
 * form and is written as null. The harness holds no JSON library of its own (org.json is the
 * platform's and absent from plain JVM tests).
 */
object Json {
    /** The JSON text of [value], compact unless [indent] is given. */
    fun write(value: Any?, indent: String? = null): String = StringBuilder().also { write(it, value, indent, "") }.toString()

    private fun write(out: StringBuilder, value: Any?, indent: String?, at: String) {
        when (value) {
            null -> out.append("null")

            is Boolean -> out.append(value)

            is Int, is Long, is Short, is Byte -> out.append(value)

            is Double -> out.append(number(value))

            is Float -> out.append(number(value.toDouble()))

            is String -> string(out, value)

            is Map<*, *> -> container(out, value.entries.toList(), '{', '}', indent, at) { entry, inner ->
                string(out, entry.key as? String ?: error("a JSON object's key must be a string, found ${entry.key}"))
                out.append(if (indent == null) ":" else ": ")
                write(out, entry.value, indent, inner)
            }

            is Iterable<*> -> container(out, value.toList(), '[', ']', indent, at) { item, inner -> write(out, item, indent, inner) }

            is Array<*> -> write(out, value.toList(), indent, at)

            else -> error("no JSON form for ${value::class.qualifiedName}")
        }
    }

    private fun <T> container(
        out: StringBuilder,
        items: List<T>,
        open: Char,
        close: Char,
        indent: String?,
        at: String,
        item: (T, String) -> Unit
    ) {
        out.append(open)
        if (items.isEmpty()) {
            out.append(close)
            return
        }
        val inner = if (indent == null) at else at + indent
        items.forEachIndexed { i, x ->
            if (i > 0) out.append(',')
            if (indent != null) out.append('\n').append(inner)
            item(x, inner)
        }
        if (indent != null) out.append('\n').append(at)
        out.append(close)
    }

    /** A finite number in its shortest form that reads back as the same Double; null otherwise. */
    fun number(value: Double): String = when {
        !value.isFinite() -> "null"
        value == Math.rint(value) && kotlin.math.abs(value) < 1e15 -> value.toLong().toString()
        else -> value.toString()
    }

    private fun string(out: StringBuilder, s: String) {
        out.append('"')
        for (c in s) {
            when (c) {
                '"' -> out.append("\\\"")
                '\\' -> out.append("\\\\")
                '\n' -> out.append("\\n")
                '\r' -> out.append("\\r")
                '\t' -> out.append("\\t")
                else -> if (c < ' ') out.append("\\u%04x".format(java.util.Locale.ROOT, c.code)) else out.append(c)
            }
        }
        out.append('"')
    }

    /**
     * Reads a JSON text. Objects become maps in their order, arrays lists, numbers Long when they
     * are written without a fraction or an exponent and fit, else Double. Throws [IllegalArgumentException]
     * with the position on anything that is not JSON.
     */
    fun read(text: String): Any? {
        val reader = Reader(text)
        reader.space()
        val value = reader.value()
        reader.space()
        if (reader.i != text.length) reader.fail("text after the value")
        return value
    }

    private class Reader(val s: String) {
        var i = 0

        fun fail(what: String): Nothing = throw IllegalArgumentException("not JSON at character ${i + 1}: $what")

        fun space() {
            while (i < s.length && s[i] in " \t\r\n") i++
        }

        fun value(): Any? {
            if (i >= s.length) fail("the text ends where a value is expected")
            return when (s[i]) {
                '{' -> obj()
                '[' -> array()
                '"' -> string()
                't' -> word("true", true)
                'f' -> word("false", false)
                'n' -> word("null", null)
                else -> number()
            }
        }

        fun word(w: String, v: Any?): Any? {
            if (!s.startsWith(w, i)) fail("unknown word")
            i += w.length
            return v
        }

        fun obj(): Map<String, Any?> {
            val map = LinkedHashMap<String, Any?>()
            i++
            space()
            if (i < s.length && s[i] == '}') {
                i++
                return map
            }
            while (true) {
                space()
                if (i >= s.length || s[i] != '"') fail("a key is expected")
                val key = string()
                space()
                if (i >= s.length || s[i] != ':') fail("':' is expected")
                i++
                space()
                if (map.containsKey(key)) fail("the key \"$key\" twice")
                map[key] = value()
                space()
                if (i < s.length && s[i] == ',') {
                    i++
                    continue
                }
                if (i < s.length && s[i] == '}') {
                    i++
                    return map
                }
                fail("',' or '}' is expected")
            }
        }

        fun array(): List<Any?> {
            val list = ArrayList<Any?>()
            i++
            space()
            if (i < s.length && s[i] == ']') {
                i++
                return list
            }
            while (true) {
                space()
                list.add(value())
                space()
                if (i < s.length && s[i] == ',') {
                    i++
                    continue
                }
                if (i < s.length && s[i] == ']') {
                    i++
                    return list
                }
                fail("',' or ']' is expected")
            }
        }

        fun string(): String {
            val out = StringBuilder()
            i++
            while (true) {
                if (i >= s.length) fail("the text ends inside a string")
                val c = s[i++]
                when {
                    c == '"' -> return out.toString()

                    c == '\\' -> {
                        if (i >= s.length) fail("the text ends inside an escape")
                        when (val e = s[i++]) {
                            '"' -> out.append('"')

                            '\\' -> out.append('\\')

                            '/' -> out.append('/')

                            'b' -> out.append('\b')

                            'f' -> out.append('\u000C')

                            'n' -> out.append('\n')

                            'r' -> out.append('\r')

                            't' -> out.append('\t')

                            'u' -> {
                                if (i + 4 > s.length) fail("a short \\u escape")
                                val hex = s.substring(i, i + 4)
                                if (!hex.all {
                                        it.isDigit() || it.lowercaseChar() in 'a'..'f'
                                    }
                                ) {
                                    fail("a \\u escape that is not hexadecimal")
                                }
                                out.append(hex.toInt(16).toChar())
                                i += 4
                            }

                            else -> fail("an unknown escape \\$e")
                        }
                    }

                    c < ' ' -> fail("a control character inside a string")

                    else -> out.append(c)
                }
            }
        }

        fun number(): Any {
            val start = i
            if (i < s.length && s[i] == '-') i++
            val digits = i
            while (i < s.length && s[i].isDigit()) i++
            if (i == digits) fail("a value is expected")
            if (s[digits] == '0' && i - digits > 1) fail("a number with a leading zero")
            var integral = true
            if (i < s.length && s[i] == '.') {
                integral = false
                i++
                val frac = i
                while (i < s.length && s[i].isDigit()) i++
                if (i == frac) fail("a digit is expected after '.'")
            }
            if (i < s.length && (s[i] == 'e' || s[i] == 'E')) {
                integral = false
                i++
                if (i < s.length && (s[i] == '+' || s[i] == '-')) i++
                val exp = i
                while (i < s.length && s[i].isDigit()) i++
                if (i == exp) fail("a digit is expected in the exponent")
            }
            val text = s.substring(start, i)
            return if (integral) text.toLongOrNull() ?: text.toDouble() else text.toDouble()
        }
    }
}
