package sunshine.harness.world

import java.net.URI
import java.net.URLDecoder
import java.nio.charset.StandardCharsets
import sunshine.harness.geo.TileKeyH
import sunshine.harness.run.JsonObject
import sunshine.harness.run.RequestKind
import sunshine.harness.run.RequestRef

/**
 * The request log of a scenario (STEPS.md 4.2 and 5.4, design D5.4): every request that the app
 * sends, in the order in which it sent them, with the instant of S, the server, the address as
 * sent (percent-encoding included), the method, the headers, how it ended and when. A request to
 * another host is logged too, without a server. Checks read the log, never what the app says it
 * requested (web report R4).
 *
 * Thread-safe: the app may send from any thread.
 */
class RequestLog {
    private val entries = ArrayList<LoggedRequest>()

    /** The order of the log's events, sendings and ends together (step 174: what was in progress at once). */
    private val events = java.util.concurrent.atomic.AtomicLong()

    /**
     * The app's process that sends a request, as a number from 1 (step 175: "within each launch");
     * 0 where it cannot be told. Package 05's rules set it for each world (`RequestChecks.processes`).
     */
    @Volatile var process: () -> Int = { 0 }

    /**
     * The processes of earlier phases (change `emulator-real-ends`): after a real end of the app's
     * process the numbers go on after the highest one that sent a request.
     */
    @Volatile var processBase = 0

    /** Adds a request at [sentMs]; it is in progress until [LoggedRequest.end] is set. */
    fun add(sentMs: Long, url: String, method: String, headers: Map<String, String>): LoggedRequest {
        val sender = process().let { if (it == 0) 0 else it + processBase }
        return synchronized(entries) {
            LoggedRequest(entries.size + 1, sentMs, url, method, headers, sender, events.incrementAndGet(), events).also { entries.add(it) }
        }
    }

    /** Every request so far, in the order of sending. */
    fun all(): List<LoggedRequest> = synchronized(entries) { entries.toList() }

    /** The requests of a `{request-kind}` (STEPS.md 3.6), in the order of sending. */
    fun of(kind: RequestKind): List<LoggedRequest> = all().filter { matches(kind, it) }

    /** The request that a `{request}` names (3.6), or null when no such request has been sent. */
    fun find(ref: RequestRef): LoggedRequest? = of(ref.kind).let { if (ref.first) it.firstOrNull() else it.lastOrNull() }

    /**
     * What a real end of the app's process carries (change `emulator-real-ends`): every request
     * with its end. A request still in progress ends now, as the server sees a connection that
     * the ended process dropped: a failure.
     */
    fun carry(nowMs: Long): Map<String, Any?> {
        val all = all()
        for (r in all) if (r.end == null) r.finish(RequestEnd.Failure("the app's process ended"), nowMs)
        return linkedMapOf(
            "events" to events.get(),
            "processes" to maxOf(processBase, all.maxOfOrNull { it.process } ?: 0),
            "entries" to all.map { r ->
                linkedMapOf(
                    "number" to r.number,
                    "sentMs" to r.sentMs,
                    "url" to r.url,
                    "method" to r.method,
                    "headers" to r.headers,
                    "process" to r.process,
                    "sentOrder" to r.sentOrder,
                    "end" to endJson(r.end),
                    "endMs" to r.endMs,
                    "endOrder" to r.endOrder
                )
            }
        )
    }

    /** The next phase takes up the log that [carry] gave. */
    fun resume(carried: JsonObject) {
        synchronized(entries) {
            check(entries.isEmpty()) { "the log is taken up before the first request" }
            events.set(carried.long("events"))
            processBase = carried.int("processes")
            for (e in carried.objects("entries")) {
                @Suppress("UNCHECKED_CAST")
                val headers = e.obj("headers").toMap() as Map<String, String>
                val r =
                    LoggedRequest(
                        e.int("number"),
                        e.long("sentMs"),
                        e.string("url"),
                        e.string("method"),
                        headers,
                        e.int("process"),
                        e.long("sentOrder"),
                        events
                    )
                r.restoreEnd(endOf(e.raw("end")), e.raw("endMs") as Long?, e.raw("endOrder") as Long?)
                entries.add(r)
            }
        }
    }

    /** The log as lines, for the artifacts of a failed scenario (DX-5). */
    fun describe(): List<String> = all().map { it.toString() }

    companion object {
        private fun endJson(end: RequestEnd?): Any? = when (end) {
            null -> null
            is RequestEnd.Answer -> linkedMapOf("answer" to end.status)
            is RequestEnd.Failure -> linkedMapOf("failure" to end.reason)
            RequestEnd.Cancelled -> "cancelled"
            RequestEnd.Offline -> "offline"
        }

        private fun endOf(value: Any?): RequestEnd? = when (value) {
            null -> null

            "cancelled" -> RequestEnd.Cancelled

            "offline" -> RequestEnd.Offline

            is Map<*, *> -> (value["answer"] as Long?)?.let { RequestEnd.Answer(it.toInt()) }
                ?: RequestEnd.Failure(value["failure"] as String)

            else -> throw IllegalArgumentException("a request's end cannot be read: $value")
        }

        /** Whether [request] is one of the requests that [kind] counts (3.6). */
        fun matches(kind: RequestKind, request: LoggedRequest): Boolean = when (kind) {
            is RequestKind.ToServer -> request.server == kind.server

            is RequestKind.Tiles ->
                request.server == kind.server && request.tile != null &&
                    (kind.zooms == null || request.tile.z in kind.zooms)

            is RequestKind.DifferentTiles ->
                request.server == kind.server && request.tile != null &&
                    (kind.zooms == null || request.tile.z in kind.zooms)

            is RequestKind.ForTile -> request.server == kind.server && request.tile == kind.key

            RequestKind.Searches -> request.server == Servers.SEARCH

            is RequestKind.ForSearch -> request.server == Servers.SEARCH && request.query("q") == kind.text
        }
    }
}

/** How a request ended (STEPS.md 4.2). */
sealed interface RequestEnd {
    /** An answer with this status arrived whole. */
    data class Answer(val status: Int) : RequestEnd

    /** It failed without an answer: a network error, no connection made, a refused host. */
    data class Failure(val reason: String) : RequestEnd

    /** The app cancelled it. */
    data object Cancelled : RequestEnd

    /** The device was offline: it failed at once and reached no server. */
    data object Offline : RequestEnd
}

/** One request of the log. */
class LoggedRequest internal constructor(
    /** Its place in the log, from 1. */
    val number: Int,
    /** The instant of S at which the app sent it. */
    val sentMs: Long,
    /** The address as sent. */
    val url: String,
    val method: String,
    /** The headers as the app set them. */
    val headers: Map<String, String>,
    /** The app's process that sent it (RequestLog.process), 0 where unknown. */
    val process: Int = 0,
    /** Its sending's place among the log's events (sendings and ends). */
    val sentOrder: Long = 0,
    private val events: java.util.concurrent.atomic.AtomicLong? = null
) {
    private val uri: URI? = try {
        URI(url)
    } catch (e: java.net.URISyntaxException) {
        null
    }

    /** The host of the address, lower case, or null when the address cannot be read. */
    val host: String? = uri?.host?.lowercase()

    /** The server of SRC-1 that the address names, or null for any other host. */
    val server: String? = host?.takeIf { it in Servers.ALL && uri?.scheme == "https" }

    /** The tile that a tile request asks for, read from its path (`/{z}/{x}/{y}.png` or `.webp`). */
    val tile: TileKeyH? = run {
        val path = uri?.rawPath ?: return@run null
        val suffix = when (server) {
            Servers.MAP -> ".png"
            Servers.ELEVATION -> ".webp"
            else -> return@run null
        }
        val m = Regex("^/(\\d+)/(\\d+)/(\\d+)${Regex.escape(suffix)}$").find(path) ?: return@run null
        TileKeyH(m.groupValues[1].toInt(), m.groupValues[2].toInt(), m.groupValues[3].toInt())
    }

    @Volatile private var endState: RequestEnd? = null

    @Volatile private var endAt: Long? = null

    @Volatile private var endAtOrder: Long? = null

    /** How it ended, or null while it is in progress. */
    val end: RequestEnd? get() = endState

    /** The instant of S at which it ended. */
    val endMs: Long? get() = endAt

    /** Its end's place among the log's events, after every event before it; null while in progress. */
    val endOrder: Long? get() = endAtOrder

    /** Its end as an earlier phase logged it (change `emulator-real-ends`). */
    internal fun restoreEnd(end: RequestEnd?, atMs: Long?, order: Long?) {
        synchronized(this) {
            endState = end
            endAt = atMs
            endAtOrder = order
        }
    }

    /** Ends it once; a later end is ignored (a cancellation after the answer). */
    fun finish(end: RequestEnd, atMs: Long) {
        synchronized(this) {
            if (endState != null) return
            endState = end
            endAt = atMs
            endAtOrder = events?.incrementAndGet()
        }
    }

    /** The decoded value of a query parameter, or null when it is absent. */
    fun query(name: String): String? {
        val raw = uri?.rawQuery ?: return null
        for (pair in raw.split('&')) {
            val eq = pair.indexOf('=')
            val key = if (eq < 0) pair else pair.substring(0, eq)
            if (decode(key) == name) return if (eq < 0) "" else decode(pair.substring(eq + 1))
        }
        return null
    }

    /** A header's value by its name, in any letter case. */
    fun header(name: String): String? = headers.entries.firstOrNull { it.key.equals(name, ignoreCase = true) }?.value

    override fun toString(): String =
        "#$number at S=$sentMs ms: $method $url ${headers.entries.joinToString(", ", "{", "}") { "${it.key}: ${it.value}" }}" +
            " -> ${end ?: "in progress"}${endMs?.let { " at S=$it ms" } ?: ""}"

    /** Percent-decoding as a query string has it: `+` is a space, `%2B` a plus. */
    private fun decode(s: String): String = try {
        URLDecoder.decode(s, StandardCharsets.UTF_8)
    } catch (e: IllegalArgumentException) {
        s
    }
}
