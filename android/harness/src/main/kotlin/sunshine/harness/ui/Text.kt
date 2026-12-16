package sunshine.harness.ui

import androidx.compose.ui.semantics.SemanticsActions
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.semantics.getOrNull
import androidx.compose.ui.text.TextLayoutResult
import sunshine.harness.run.ScenarioRun

/**
 * Reading text as the element checks compare it (STEPS.md 3.4, 3.8; steps 103 to 105): the lines
 * of a text as drawn, and the separate lines of an element.
 *
 * Lines come from the text layout that Compose's semantics give each text node
 * (`GetTextLayoutResult`), so they are the lines that the node draws, wrapping and ellipsis
 * included, on the JVM and on the emulator alike.
 */
class Text(private val run: ScenarioRun) {
    /**
     * The lines of [node]'s text as drawn on the screen, in order (step 105): every line of every
     * text node inside it, in reading order, as far as the node shows it (a line wholly outside
     * the node's visible part is not drawn); each trimmed, a line that ends in an ellipsis with
     * `…`; empty lines left out.
     */
    fun lines(node: Node): List<String> {
        val out = ArrayList<String>()
        for (n in node.withDescendants()) {
            val text = textOf(n) ?: continue
            val layout = layout(n)
            if (layout == null) {
                out += text.split('\n').map { it.trim() }.filter { it.isNotEmpty() }
                continue
            }
            val laid = layout.layoutInput.text.text
            val top = n.sn.positionOnScreen.y
            val visible = n.visiblePx
            for (i in 0 until layout.lineCount) {
                val lineTop = top + layout.getLineTop(i)
                val lineBottom = top + layout.getLineBottom(i)
                if (lineBottom <= visible.top + 0.5f || lineTop >= visible.bottom - 0.5f) continue
                val end = layout.getLineEnd(i, visibleEnd = true).coerceAtMost(laid.length)
                val start = layout.getLineStart(i).coerceAtMost(end)
                val line = laid.substring(start, end).trim() + if (layout.isLineEllipsized(i)) "…" else ""
                if (line.isNotEmpty()) out += line
            }
        }
        return out
    }

    /**
     * The separate lines of [node] (step 104): its texts' own lines (a text breaks into lines only
     * at a line break; wrapping does not make a new line), with texts side by side on the screen
     * joined into one line by a space, left to right; top to bottom. White space is made one
     * space and trimmed (3.4); empty lines are left out.
     */
    fun rows(node: Node): List<String> {
        val items = ArrayList<Item>()
        var order = 0
        for (n in node.withDescendants()) {
            val text = textOf(n) ?: continue
            val layout = layout(n)
            val origin = n.sn.positionOnScreen
            var offset = 0
            for (part in text.split('\n')) {
                val at = offset
                offset += part.length + 1
                val clean = Node.normalize(part)
                if (clean.isEmpty()) continue
                if (layout != null && at <= layout.layoutInput.text.length) {
                    val line = layout.getLineForOffset(at)
                    items += Item(
                        origin.y + layout.getLineTop(line),
                        origin.y + layout.getLineBottom(line),
                        origin.x + layout.getLineLeft(line),
                        order++,
                        clean
                    )
                } else {
                    // Without a layout the parts stand on lines of their own, in reading order.
                    val y = origin.y + order * 1e4f
                    items += Item(y, y + 1f, origin.x, order++, clean)
                }
            }
        }
        val sorted = items.sortedWith(compareBy({ it.top }, { it.order }))
        val rows = ArrayList<MutableList<Item>>()
        for (item in sorted) {
            val row = rows.lastOrNull()
            if (row != null && sameRow(row, item.top, item.bottom)) row += item else rows += mutableListOf(item)
        }
        return rows.map { row -> Node.normalize(row.sortedWith(compareBy({ it.left }, { it.order })).joinToString(" ") { it.text }) }
    }

    /** Two texts are on one row when their lines overlap by more than half the lower one's height. */
    private fun sameRow(row: List<Item>, top: Float, bottom: Float): Boolean {
        val rowTop = row.minOf { it.top }
        val rowBottom = row.maxOf { it.bottom }
        val overlap = minOf(rowBottom, bottom) - maxOf(rowTop, top)
        return overlap > 0.5f * minOf(rowBottom - rowTop, bottom - top)
    }

    /** The node's own text: an editable field's text, else its text; null when it has none. */
    private fun textOf(n: Node): String? {
        val c = n.sn.config
        c.getOrNull(SemanticsProperties.EditableText)?.let { return it.text }
        return c.getOrNull(SemanticsProperties.Text)?.joinToString("\n") { it.text }
    }

    /** The node's text layout, as Compose's semantics give it; read on the main thread. */
    private fun layout(n: Node): TextLayoutResult? {
        val action = n.sn.config.getOrNull(SemanticsActions.GetTextLayoutResult)?.action ?: return null
        return run.device.main.run {
            val results = ArrayList<TextLayoutResult>()
            if (action(results)) results.firstOrNull() else null
        }
    }
}

/** One line of a text with its place on the screen, for [Text.rows]. */
private data class Item(val top: Float, val bottom: Float, val left: Float, val order: Int, val text: String)

/**
 * The pattern of step 103 (`{target} shows {text} where:`): the text's placeholders `<name>`
 * stand for values, the rest is compared code point by code point (3.2). Each row of the table
 * names a placeholder, its expected value and an optional tolerance:
 *
 * - `any time` (a time `H:MM` or `HH:MM` of the day), `any number` (`12`, `-1.5`; `−` for minus),
 *   `any whole number`, `any duration` (`{n} {unit}` and more of them, units `ms`, `s`, `min`,
 *   `h`, `day`, `days`), `any text` (also none);
 * - `at least {n}`, `at most {n}`: a number, both ends included (3.8);
 * - a time, a number, or a text: that value; a time within `±{n} min`, a number within `±{n}`
 *   or `±{n} %` of the expected value when the row gives one, else exactly (3.8).
 *
 * A placeholder that the table does not name matches any text, apart from those of `{text}`
 * (`<version>`, `<application id>`), which stand for their values (3.2). When the pattern can be
 * matched in several ways, it matches when one of them gives every placeholder its value.
 */
object TextPattern {
    /** One row of the table. */
    data class Row(val name: String, val value: String, val tolerance: String = "")

    /** A table or pattern that the step cannot use (a writing error, not a failure of the app). */
    class Bad(message: String) : IllegalArgumentException(message)

    private val PLACEHOLDER = Regex("<([^<>]+)>")
    private const val TIME = "\\d{1,2}:\\d{2}"
    private const val NUMBER = "[-−]?\\d+(?:\\.\\d+)?"
    private const val WHOLE = "[-−]?\\d+"
    private const val UNIT = "(?:ms|s|min|h|days?)"
    private const val DURATION = "\\d+(?:\\.\\d+)? $UNIT(?: \\d+(?:\\.\\d+)? $UNIT)*"

    private sealed interface Segment

    private data class Literal(val text: String) : Segment

    private class Slot(val name: String, val token: Regex, val describe: String, val accepts: (String) -> Boolean) : Segment

    /**
     * Null when [actual] matches [pattern] with [rows]; else why not, naming the placeholder whose
     * value differs where the text has the pattern's shape. [placeholders] holds the values of the
     * `{text}` placeholders (`<version>` and its kind).
     */
    fun mismatch(pattern: String, actual: String, rows: List<Row>, placeholders: Map<String, String>): String? {
        val segments = segments(pattern, rows, placeholders)
        val failed = HashSet<Long>()
        var valueFault: String? = null

        fun match(index: Int, pos: Int): Boolean {
            if (index == segments.size) return pos == actual.length
            val key = index.toLong() shl 32 or pos.toLong()
            if (key in failed) return false
            val ok = when (val s = segments[index]) {
                is Literal -> actual.startsWith(s.text, pos) && match(index + 1, pos + s.text.length)

                is Slot -> (actual.length downTo pos).any { end ->
                    val token = actual.substring(pos, end)
                    if (!s.token.matches(token)) return@any false
                    if (!s.accepts(token)) {
                        if (valueFault == null) valueFault = "<${s.name}> is `$token`, expected ${s.describe}"
                        return@any false
                    }
                    match(index + 1, end)
                }
            }
            if (!ok) failed += key
            return ok
        }

        if (match(0, 0)) return null
        return valueFault ?: "the text does not have the pattern's shape"
    }

    private fun segments(pattern: String, rows: List<Row>, placeholders: Map<String, String>): List<Segment> {
        val byName = rows.associateBy { it.name }
        if (byName.size != rows.size) throw Bad("the table names a placeholder twice")
        val used = PLACEHOLDER.findAll(pattern).map { it.groupValues[1] }.toSet()
        for (row in rows) if (row.name !in used) throw Bad("the table names <${row.name}>, which the text `$pattern` does not hold")
        val out = ArrayList<Segment>()
        var last = 0
        for (m in PLACEHOLDER.findAll(pattern)) {
            if (m.range.first > last) out += Literal(pattern.substring(last, m.range.first))
            last = m.range.last + 1
            val name = m.groupValues[1]
            val row = byName[name]
            when {
                row != null -> out += slot(row)

                m.value in sunshine.harness.world.RequestChecks.KNOWN_PLACEHOLDERS ->
                    out += Literal(placeholders[m.value] ?: throw Bad("the placeholder ${m.value} has no value on Android (STEPS.md 3.2)"))

                else -> out += Slot(name, Regex(".*"), "any text") { true }
            }
        }
        if (last < pattern.length) out += Literal(pattern.substring(last))
        // Neighbouring literals (a placeholder replaced by its value) are one.
        val merged = ArrayList<Segment>()
        for (s in out) {
            val previous = merged.lastOrNull()
            if (s is Literal && previous is Literal) merged[merged.size - 1] = Literal(previous.text + s.text) else merged += s
        }
        return merged
    }

    private fun slot(row: Row): Slot {
        val v = row.value.trim()
        val t = row.tolerance.trim()
        fun noTolerance() {
            if (t.isNotEmpty()) throw Bad("<${row.name}>: the value `$v` takes no tolerance, found `$t`")
        }
        Regex("at (least|most) ($NUMBER)").matchEntire(v)?.let { m ->
            noTolerance()
            val bound = number(m.groupValues[2])
            val least = m.groupValues[1] == "least"
            return Slot(row.name, Regex(NUMBER), v) { if (least) number(it) >= bound else number(it) <= bound }
        }
        when (v) {
            "any time" -> {
                noTolerance()
                return Slot(row.name, Regex(TIME), "any time") { validTime(it) }
            }

            "any number" -> {
                noTolerance()
                return Slot(row.name, Regex(NUMBER), "any number") { true }
            }

            "any whole number" -> {
                noTolerance()
                return Slot(row.name, Regex(WHOLE), "any whole number") { true }
            }

            "any duration" -> {
                noTolerance()
                return Slot(row.name, Regex(DURATION), "any duration") { true }
            }

            "any text" -> {
                noTolerance()
                return Slot(row.name, Regex(".*"), "any text") { true }
            }
        }
        if (Regex(TIME).matches(v)) {
            val minutes = Regex("±(\\d+(?:\\.\\d+)?) min").matchEntire(t)?.groupValues?.get(1)?.toDouble()
            if (t.isNotEmpty() && minutes == null) throw Bad("<${row.name}>: a time takes a tolerance `±{n} min`, found `$t`")
            val expected = minutesOf(v)
            return Slot(row.name, Regex(TIME), if (minutes == null) "`$v`" else "`$v` ±${t.removePrefix("±")}") {
                validTime(it) && aroundClock(minutesOf(it), expected) <= (minutes ?: 0.0) + 1e-9
            }
        }
        if (Regex(NUMBER).matches(v)) {
            val expected = number(v)
            val percent = Regex("±(\\d+(?:\\.\\d+)?) %").matchEntire(t)?.groupValues?.get(1)?.toDouble()
            val absolute = Regex("±(\\d+(?:\\.\\d+)?)").matchEntire(t)?.groupValues?.get(1)?.toDouble()
            if (t.isNotEmpty() && percent == null && absolute == null) {
                throw Bad("<${row.name}>: a number takes a tolerance `±{n}` or `±{n} %`, found `$t`")
            }
            val allowed = percent?.let { kotlin.math.abs(expected) * it / 100 } ?: absolute ?: 0.0
            return Slot(row.name, Regex(NUMBER), if (t.isEmpty()) "`$v`" else "`$v` $t") {
                kotlin.math.abs(number(it) - expected) <= allowed + 1e-9
            }
        }
        noTolerance()
        return Slot(row.name, Regex(".*"), "`$v`") { it == v }
    }

    private fun number(s: String) = s.replace('−', '-').toDouble()

    private fun validTime(s: String): Boolean = s.split(':').let { it[0].toInt() in 0..23 && it[1].toInt() in 0..59 }

    private fun minutesOf(s: String): Int = s.split(':').let { it[0].toInt() * 60 + it[1].toInt() }

    private fun aroundClock(a: Int, b: Int): Double {
        val d = Math.floorMod(a - b, 1440)
        return minOf(d, 1440 - d).toDouble()
    }
}

/**
 * Addresses as the URL standard (WHATWG) writes them out after parsing (step 111), which browsers
 * and the platforms do to a link's address before they open it: the scheme and a special
 * scheme's host in lower case, a default port left out, an empty path of a special scheme written
 * `/`, `.` and `..` segments resolved, and the characters that the standard encodes in the path,
 * the query and the fragment percent-encoded (UTF-8). Nothing else is normalised: so
 * `https://opentopomap.org` and `https://opentopomap.org/` are the same address, and
 * `https://example.org/a` and `https://example.org/a/` are not.
 */
object Address {
    private val SPECIAL = mapOf("http" to 80, "https" to 443, "ws" to 80, "wss" to 443, "ftp" to 21, "file" to null)

    /** [input] written out as the URL standard serialises it. */
    fun serialize(input: String): String {
        val trimmed = input.trim { it <= ' ' }.filter { it != '\t' && it != '\n' && it != '\r' }
        val m = Regex("^([A-Za-z][A-Za-z0-9+.\\-]*):(.*)$", RegexOption.DOT_MATCHES_ALL).matchEntire(trimmed) ?: return trimmed
        val scheme = m.groupValues[1].lowercase()
        var rest = m.groupValues[2]
        val hash = rest.indexOf('#')
        val fragment = if (hash >= 0) rest.substring(hash + 1) else null
        if (hash >= 0) rest = rest.substring(0, hash)
        val question = rest.indexOf('?')
        val query = if (question >= 0) rest.substring(question + 1) else null
        if (question >= 0) rest = rest.substring(0, question)
        val special = scheme in SPECIAL
        val out = StringBuilder(scheme).append(':')
        if (special) {
            rest = rest.replace('\\', '/').trimStart('/')
            val slash = rest.indexOf('/')
            val authority = if (slash >= 0) rest.substring(0, slash) else rest
            val path = if (slash >= 0) rest.substring(slash) else ""
            val at = authority.lastIndexOf('@')
            val userinfo = if (at >= 0) authority.substring(0, at) else null
            var hostPort = if (at >= 0) authority.substring(at + 1) else authority
            var port: String? = null
            val colon = hostPort.lastIndexOf(':')
            if (colon >= 0 && !hostPort.endsWith("]")) {
                port = hostPort.substring(colon + 1)
                hostPort = hostPort.substring(0, colon)
            }
            out.append("//")
            if (!userinfo.isNullOrEmpty()) out.append(userinfo).append('@')
            out.append(hostPort.lowercase())
            val portNumber = port?.takeIf { it.isNotEmpty() }?.toIntOrNull()
            if (portNumber != null && portNumber != SPECIAL[scheme]) out.append(':').append(portNumber)
            out.append(path(path.ifEmpty { "/" }))
        } else if (rest.startsWith("//")) {
            val slash = rest.indexOf('/', 2)
            val authority = if (slash >= 0) rest.substring(2, slash) else rest.substring(2)
            out.append("//").append(authority).append(path(if (slash >= 0) rest.substring(slash) else ""))
        } else {
            out.append(encode(rest) { false })
        }
        if (query != null) out.append('?').append(encode(query) { it in " \"#<>" || (special && it == '\'') })
        if (fragment != null) out.append('#').append(encode(fragment) { it in " \"<>`" })
        return out.toString()
    }

    private fun path(path: String): String {
        if (path.isEmpty()) return ""
        val segments = path.removePrefix("/").split('/')
        val out = ArrayList<String>()
        for ((i, segment) in segments.withIndex()) {
            val last = i == segments.size - 1
            when (segment.lowercase()) {
                ".", "%2e" -> if (last) out += ""

                "..", ".%2e", "%2e.", "%2e%2e" -> {
                    if (out.isNotEmpty()) out.removeAt(out.size - 1)
                    if (last) out += ""
                }

                else -> out += encode(segment) { it in " \"#<>?`{}" }
            }
        }
        return "/" + out.joinToString("/")
    }

    /** Percent-encodes the C0 controls, the characters above `~` (as UTF-8) and those that [set] names. */
    private fun encode(text: String, set: (Char) -> Boolean): String {
        val out = StringBuilder()
        var i = 0
        while (i < text.length) {
            val c = text[i]
            val cp = text.codePointAt(i)
            val n = Character.charCount(cp)
            if (cp < 0x20 || cp > 0x7E || set(c)) {
                for (b in String(
                    Character.toChars(cp)
                ).toByteArray(Charsets.UTF_8)) {
                    out.append('%').append("%02X".format(b.toInt() and 0xFF))
                }
            } else {
                out.append(c)
            }
            i += n
        }
        return out.toString()
    }
}
