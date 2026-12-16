package sunshine.harness.world

import android.content.Context
import androidx.test.core.app.ApplicationProvider
import java.math.BigDecimal
import java.net.URLDecoder
import java.nio.charset.StandardCharsets
import java.util.IdentityHashMap
import sunshine.app.AppGraph
import sunshine.app.SunshineApplication
import sunshine.harness.geo.Position
import sunshine.harness.run.RequestKind

/**
 * The queries of the request checks (STEPS.md 6.13, steps 163 to 176 and 262) over the request
 * log ([RequestLog]): what the app sent, never what it says it sent (4.2). Each query is pure over
 * the logged requests, so that its unit test holds it apart from the steps. Trust-critical (QA-8).
 */
object RequestChecks {
    /**
     * The sampler of the app's process (step 175 "within each launch"; [RequestLog.process]): the
     * app's object graph, the one thing that a process end drops and a new launch builds again
     * (`SunshineApplication`, design D3), numbered from 1 in the order in which requests meet them.
     * It reads the graph without building it. 0 where no app runs (a unit test without one) or no
     * graph is built yet; all such requests count as one launch, which makes the window stricter,
     * never looser.
     */
    fun processes(): () -> Int {
        val numbers = IdentityHashMap<Any, Int>()
        return sample@{
            val app =
                try {
                    ApplicationProvider.getApplicationContext<Context>() as? SunshineApplication
                } catch (e: IllegalStateException) {
                    null
                } ?: return@sample 0
            val graph = GRAPH_FIELD?.get(app) ?: return@sample 0
            synchronized(numbers) { numbers.getOrPut(graph) { numbers.size + 1 } }
        }
    }

    /** `SunshineApplication`'s field that holds the built graph, read without building one. */
    internal val GRAPH_FIELD: java.lang.reflect.Field? =
        SunshineApplication::class.java.declaredFields.firstOrNull { it.type == AppGraph::class.java }?.also { it.isAccessible = true }

    // --- 163 -------------------------------------------------------------------------------------

    /**
     * Step 163: the requests of [kind] sent with S in [fromMs] to [toMs], both included (null: the
     * whole scenario), and their count as the kind counts them: requests, or for `different tiles`
     * the distinct tiles they asked for.
     */
    fun sent(requests: List<LoggedRequest>, kind: RequestKind, fromMs: Long?, toMs: Long?): Pair<Int, List<LoggedRequest>> {
        val matching = requests.filter {
            RequestLog.matches(kind, it) && (fromMs == null || it.sentMs >= fromMs) && (toMs == null || it.sentMs <= toMs)
        }
        val count = if (kind is RequestKind.DifferentTiles) matching.mapNotNull { it.tile }.toSet().size else matching.size
        return count to matching
    }

    // --- 165 -------------------------------------------------------------------------------------

    /** Step 165: the pattern of an address form; each `<name>` is one or more characters other than `/`, `?`, `&`, `=`. */
    fun form(text: String): Regex {
        val out = StringBuilder("^")
        var at = 0
        for (m in PLACEHOLDER.findAll(text)) {
            if (m.range.first > at) out.append(Regex.escape(text.substring(at, m.range.first)))
            out.append("[^/?&=]+")
            at = m.range.last + 1
        }
        if (at < text.length) out.append(Regex.escape(text.substring(at)))
        return Regex(out.append('$').toString())
    }

    private val PLACEHOLDER = Regex("<[^<>]+>")

    // --- 170 to 172 ------------------------------------------------------------------------------

    /** A header as a step names it: `Name: value` (that value exactly) or `Name` alone (any value). */
    data class HeaderSpec(val name: String, val value: String?) {
        override fun toString() = if (value == null) "`$name`" else "`$name: $value`"
    }

    /**
     * Reads a header's text; [placeholders] gives the values of `<version>` and the like (STEPS.md
     * 3.2), and a placeholder without one is an error of the scenario.
     */
    fun header(text: String, placeholders: Map<String, String>): HeaderSpec {
        val colon = text.indexOf(':')
        val name = (if (colon < 0) text else text.substring(0, colon)).trim()
        require(name.isNotEmpty() && TOKEN.matches(name)) { "`$text` names no header: a header is `Name: value` or `Name`" }
        val value = if (colon < 0) null else substitute(text.substring(colon + 1).trim(), placeholders)
        return HeaderSpec(name, value)
    }

    /** [text] with each placeholder of [placeholders] replaced; another `<…>` that names a placeholder of 3.2 is an error. */
    fun substitute(text: String, placeholders: Map<String, String>): String {
        var out = text
        for ((placeholder, value) in placeholders) out = out.replace(placeholder, value)
        for (p in KNOWN_PLACEHOLDERS) require(p !in out) { "the placeholder $p has no value on Android (STEPS.md 3.2)" }
        return out
    }

    /** The placeholders of STEPS.md 3.2. */
    val KNOWN_PLACEHOLDERS = listOf("<version>", "<application id>", "<bundle id>", "<origin>")

    private val TOKEN = Regex("[!#$%&'*+.^_`|~0-9A-Za-z-]+")

    /** Whether [request] carried [spec]: a header of that name in any letter case, with that value exactly if one is given. */
    fun carries(request: LoggedRequest, spec: HeaderSpec): Boolean {
        val values = request.headers.filterKeys { it.equals(spec.name, ignoreCase = true) }.values
        if (values.isEmpty()) return false
        return spec.value == null || values.any { it == spec.value }
    }

    // --- 174, 175 --------------------------------------------------------------------------------

    /**
     * Step 174: the most [requests] in progress at once, in the order of the log's events (a request
     * is in progress from its sending until it ends; one that has not ended still is), with the
     * requests of the first moment at which so many were.
     */
    fun mostAtOnce(requests: List<LoggedRequest>): List<LoggedRequest> {
        val events = ArrayList<Pair<Long, LoggedRequest>>()
        for (r in requests) {
            events += r.sentOrder to r
            r.endOrder?.let { events += it to r }
        }
        events.sortBy { it.first }
        val open = LinkedHashSet<LoggedRequest>()
        var most = emptyList<LoggedRequest>()
        for ((order, r) in events) {
            if (order == r.sentOrder) open.add(r) else open.remove(r)
            if (open.size > most.size) most = open.toList()
        }
        return most
    }

    /**
     * Step 175: the most [requests] sent in a window of [windowMs] of S, `[t, t + windowMs)`, within
     * one launch (the process that sent them, [LoggedRequest.process]); the requests of the first
     * such window.
     */
    fun busiestWindow(requests: List<LoggedRequest>, windowMs: Long): List<LoggedRequest> {
        require(windowMs > 0) { "a window of 0 s holds no request" }
        var most = emptyList<LoggedRequest>()
        for ((_, group) in requests.groupBy { it.process }.toSortedMap()) {
            val sorted = group.sortedWith(compareBy({ it.sentMs }, { it.number }))
            var end = 0
            for (start in sorted.indices) {
                while (end < sorted.size && sorted[end].sentMs < sorted[start].sentMs + windowMs) end++
                if (end - start > most.size) most = sorted.subList(start, end).toList()
            }
        }
        return most
    }

    // --- 176 -------------------------------------------------------------------------------------

    /**
     * Step 176: where [request] holds the latitude or the longitude of [position] written with 2 or
     * more decimals, or null. A number with d ≥ 2 decimals (a point or a comma) is such a coordinate
     * when it differs from the coordinate's absolute value by less than 10^−d: rounded, cut off or
     * written with more decimals, with or without its sign. The address is read as sent and
     * percent-decoded; each header by its name and value. A request has no body (`HttpRequest`).
     */
    fun coordinatesIn(request: LoggedRequest, position: Position): String? {
        val places = ArrayList<Pair<String, String>>()
        places += "its address" to request.url
        decode(request.url)?.let { if (it != request.url) places += "its address, percent-decoded," to it }
        for ((name, value) in request.headers) places += "its header `$name`" to "$name: $value"
        for ((where, text) in places) {
            val number = coordinateIn(text, position) ?: continue
            return "$where holds `$number`"
        }
        return null
    }

    /** The first number in [text] that writes a coordinate of [position] with 2 or more decimals, or null. */
    fun coordinateIn(text: String, position: Position): String? {
        for (m in NUMBER_AT.findAll(text)) {
            val written = m.groupValues[1]
            val separator = written.indexOfFirst { it == '.' || it == ',' }
            val decimals = written.length - separator - 1
            if (decimals < 2) continue
            val x = BigDecimal(written.replace(',', '.'))
            val within = BigDecimal.ONE.movePointLeft(decimals)
            for (c in listOf(position.lat, position.lon)) {
                val coordinate = BigDecimal(c.toString()).abs()
                if (x.subtract(coordinate).abs() < within) return written
            }
        }
        return null
    }

    /** At each place that no digit precedes: the number that starts there, with a point or a comma and decimals. */
    private val NUMBER_AT = Regex("(?<!\\d)(?=(\\d+[.,]\\d+))")

    // --- 262 -------------------------------------------------------------------------------------

    /** The query parameters of [url] in order, names and values percent-decoded (a `+` is a space). */
    fun queryParameters(url: String): List<Pair<String, String>> {
        val query = url.substringBefore('#').substringAfter('?', "")
        if (query.isEmpty()) return emptyList()
        return query.split('&').filter { it.isNotEmpty() }.map { pair ->
            val eq = pair.indexOf('=')
            val name = if (eq < 0) pair else pair.substring(0, eq)
            val value = if (eq < 0) "" else pair.substring(eq + 1)
            (decode(name) ?: name) to (decode(value) ?: value)
        }
    }

    /** Whether a parameter's [actual] value is [expected]: as numbers when both are numbers, else exactly. */
    fun sameValue(expected: String, actual: String): Boolean {
        val e = number(expected)
        val a = number(actual)
        return if (e != null && a != null) e.compareTo(a) == 0 else expected == actual
    }

    private fun number(s: String): BigDecimal? = s.replace('−', '-').takeIf { DECIMAL.matches(it) }?.let { BigDecimal(it) }

    private val DECIMAL = Regex("-?\\d+(\\.\\d+)?")

    /**
     * Step 262: what differs between the query parameters of [url] and [expected] (name to value,
     * each name once), or null when the address carries exactly these, each once, in any order.
     */
    fun parametersDiffer(url: String, expected: List<Pair<String, String>>): String? {
        val actual = queryParameters(url)
        val problems = ArrayList<String>()
        for ((name, value) in expected) {
            val found = actual.filter { it.first == name }
            when {
                found.isEmpty() -> problems += "no `$name` (expected `$value`)"
                found.size > 1 -> problems += "`$name` ${found.size} times (${found.joinToString(", ") { "`${it.second}`" }})"
                !sameValue(value, found[0].second) -> problems += "`$name` is `${found[0].second}`, expected `$value`"
            }
        }
        val names = expected.map { it.first }.toSet()
        for ((name, value) in actual) if (name !in names) problems += "`$name=$value` is not expected"
        return problems.takeIf { it.isNotEmpty() }?.joinToString("; ")
    }

    // --- texts -----------------------------------------------------------------------------------

    /** A request for a check's sentence: its number, address and instant as an elapsed time from [startMs]. */
    fun describe(request: LoggedRequest, startMs: Long): String =
        "#${request.number} `${request.url}` at ${seconds(request.sentMs - startMs)}"

    /** Up to [limit] requests for a check's sentence. */
    fun describe(requests: List<LoggedRequest>, startMs: Long, limit: Int = 6): String {
        if (requests.isEmpty()) return "none"
        val shown = requests.take(limit).joinToString(", ") { describe(it, startMs) }
        return if (requests.size > limit) "$shown and ${requests.size - limit} more" else shown
    }

    /** An elapsed time of S as the steps write it: `12.5 s`. */
    fun seconds(ms: Long): String = "${BigDecimal.valueOf(ms).movePointLeft(3).stripTrailingZeros().toPlainString()} s"

    private fun decode(s: String): String? = try {
        URLDecoder.decode(s, StandardCharsets.UTF_8)
    } catch (e: IllegalArgumentException) {
        null
    }

    /** The values of the placeholders of STEPS.md 3.2 that Android has: the installed app's version and application id. */
    fun placeholders(context: Context): Map<String, String> {
        @Suppress("DEPRECATION")
        val info = context.packageManager.getPackageInfo(context.packageName, 0)
        val version = info.versionName?.takeIf { it.isNotEmpty() } ?: throw IllegalStateException("the installed app has no versionName")
        return mapOf("<version>" to version, "<application id>" to context.packageName)
    }
}
