package sunshine.app.data

import java.time.ZonedDateTime
import java.time.format.DateTimeFormatter
import java.time.format.DateTimeParseException
import java.util.PriorityQueue
import sunshine.app.BuildConfig
import sunshine.app.platform.Cancellable
import sunshine.app.platform.HttpEvents
import sunshine.app.platform.HttpRequest
import sunshine.app.platform.Platform

/** The three servers of SRC-1, by their hosts (NETW-1). */
enum class Server(val host: String) {
    MAP("tile.opentopomap.org"),
    ELEVATION("tiles.mapterhorn.com"),
    SEARCH("photon.komoot.io")
}

/** What a request is for: NETW-4's limits and NETW-8's retries differ by kind. */
enum class Kind { MAP, ELEVATION, REGION, SEARCH }

/** How a request ended. */
sealed interface Outcome {
    /** An answer of the server, whole: its status, headers (names in lower case) and body. */
    class Answer(val status: Int, val headers: Map<String, String>, val body: ByteArray) : Outcome

    /** No answer: a network error, a timeout of NETW-6, offline. */
    class Failure(val reason: String) : Outcome
}

/**
 * Every request of the app (NETW-1 to NETW-9, design D4.7): per server the limits of NETW-4, the
 * timeouts of NETW-6 as timers on the app's clock, a server's pause (NETW-9), the header of NETW-2.
 * A held request has not failed; cancelled, or found no longer needed when its turn comes, it is
 * dropped unsent. Retries are the callers' (NETW-8): this class never repeats a request.
 *
 * **Lanes.** Each request waits in the lane of its server and kind, which has its own limit
 * (NETW-4): map tiles for the map 20 in progress; elevation tiles for altitude, horizon and overlay
 * 5; region downloads 2 per server and 5 started in any second, on top of those, so that requests
 * for browsing never wait for them; Photon 1. Within a lane the request of the higher priority goes
 * first, and of equal priorities the earlier one.
 *
 * **Sending.** A request is sent when its lane has room, its server is not paused and the device is
 * online: then it is handed to the platform's `HttpEngine` with the app's `User-Agent` (NETW-2).
 * While the device is offline (ANDROID-3: no validated internet access) a request is not sent and
 * fails at once, so that nothing is repeated while there is no network; the callers ask again when
 * it returns (NETW-8, STATE-2).
 *
 * **Timeouts** (NETW-6), from the sending, as timers on [Platform.clock]: a tile request fails when
 * no connection is made within 10 s, and when no data, headers included, has arrived for 10 s (map)
 * or 20 s (elevation); a Photon request fails when its answer is not complete within 10 s. The
 * engine's own timeouts are only backstops that fire later (D5.5).
 *
 * **Pauses** (NETW-9): an answer 429, or 503 with a `Retry-After` that can be read, pauses its
 * server until the time that `Retry-After` gives (seconds or an HTTP date), or for 5 s after a 429
 * without one. During the pause no request goes to that server, of any kind; the others go on. An
 * answer with an error status is still an answer: the caller decides that it failed.
 *
 * Every member is called on the main thread, and [request]'s `onDone` runs there, never inside the
 * call that made the request.
 */
class Scheduler(private val platform: Platform, private val connectivity: Connectivity) : AppService {
    private val lanes = HashMap<Pair<Server, Kind>, Lane>()
    private val pausedUntil = HashMap<Server, Long>()
    private val pauseTimers = HashMap<Server, Cancellable>()
    private val active = LinkedHashSet<Call>()
    private var sequence = 0L
    private var closed = false

    /**
     * Sends a request when the limits allow; [onDone] runs on the main thread, once, unless the
     * request is cancelled (or dropped as no longer needed) first.
     */
    fun request(server: Server, kind: Kind, url: String, headers: Map<String, String>, onDone: (Outcome) -> Unit): Cancellable =
        request(server, kind, url, headers, priority = 0, needed = { true }, onDone = onDone)

    /**
     * As [request], with a [priority] within the lane (higher first) and a [needed] test that runs
     * on the main thread when the request's turn comes: when it gives false, the request is dropped
     * unsent and [onDone] never runs (NETW-4, NETW-9: a waiting request that is no longer needed).
     */
    fun request(
        server: Server,
        kind: Kind,
        url: String,
        headers: Map<String, String>,
        priority: Int,
        needed: () -> Boolean,
        onDone: (Outcome) -> Unit
    ): Cancellable {
        require(kind in KINDS.getValue(server)) { "a request of the kind $kind does not go to ${server.host}" }
        require(url.startsWith("https://${server.host}/")) { "NETW-1: a request to ${server.host} goes there over HTTPS, not to $url" }
        val lane = lanes.getOrPut(server to kind) { Lane(server, kind) }
        val call = Call(lane, url, withUserAgent(headers), priority, sequence++, needed, onDone)
        if (closed) return call
        if (!connectivity.online.value) {
            call.state = State.ENDED
            deliverLater(call, Outcome.Failure(OFFLINE))
            return call
        }
        lane.queue.add(call)
        pump(server)
        return call
    }

    /** The requests of [server] that are in progress now. */
    fun inProgress(server: Server): Int = lanes.values.filter { it.server == server }.sumOf { it.inProgress }

    /** The requests of [server] that wait for their turn now. */
    fun waiting(server: Server): Int = lanes.values.filter { it.server == server }.sumOf { lane ->
        lane.queue.count {
            it.state ==
                State.QUEUED
        }
    }

    /** The instant of the clock until which [server] is paused (NETW-9), or null while it is not. */
    fun pausedUntil(server: Server): Long? = pausedUntil[server]?.takeIf { it > platform.clock.nowMs() }

    override fun close() {
        if (closed) return
        closed = true
        for (lane in lanes.values) {
            for (call in lane.queue) call.state = State.CANCELLED
            lane.queue.clear()
        }
        for (call in active.toList()) call.abandon()
        active.clear()
        pauseTimers.values.forEach { it.cancel() }
        pauseTimers.clear()
        for (lane in lanes.values) lane.rateTimer?.cancel()
    }

    // --- the lanes -------------------------------------------------------------------------------------------

    private enum class State { QUEUED, SENT, ENDED, CANCELLED }

    /** The requests of one server and kind: their queue, those in progress, and the starts of the last second. */
    private inner class Lane(val server: Server, val kind: Kind) {
        val limit: Int = when (kind) {
            Kind.MAP -> MAP_LIMIT
            Kind.ELEVATION -> ELEVATION_LIMIT
            Kind.REGION -> REGION_LIMIT
            Kind.SEARCH -> SEARCH_LIMIT
        }

        /** The most requests started in any second, or null for no such limit. */
        val rate: Int? = if (kind == Kind.REGION) REGION_RATE else null

        val queue = PriorityQueue<Call>(compareByDescending<Call> { it.priority }.thenBy { it.sequence })
        var inProgress = 0
        val starts = ArrayDeque<Long>()
        var rateTimer: Cancellable? = null
    }

    /** Sends what the lanes of [server] may send now; on the main thread. */
    private fun pump(server: Server) {
        if (closed) return
        val now = platform.clock.nowMs()
        val until = pausedUntil[server]
        if (until != null && until > now) {
            if (pauseTimers[server] == null && lanes.values.any { it.server == server && it.queue.isNotEmpty() }) {
                pauseTimers[server] = platform.clock.schedule(until - now, "the pause of ${server.host} ends (NETW-9)") {
                    pauseTimers.remove(server)
                    pump(server)
                }
            }
            return
        }
        pausedUntil.remove(server)
        for (lane in lanes.values.filter { it.server == server }) pumpLane(lane, now)
    }

    private fun pumpLane(lane: Lane, now: Long) {
        while (lane.inProgress < lane.limit && lane.queue.isNotEmpty() && !closed) {
            val rate = lane.rate
            if (rate != null) {
                while (lane.starts.isNotEmpty() && lane.starts.first() <= now - RATE_WINDOW_MS) lane.starts.removeFirst()
                if (lane.starts.size >= rate) {
                    if (lane.rateTimer == null) {
                        val wait = lane.starts.first() + RATE_WINDOW_MS - now
                        lane.rateTimer = platform.clock.schedule(wait, "a region request may start (NETW-4)") {
                            lane.rateTimer = null
                            pump(lane.server)
                        }
                    }
                    return
                }
            }
            val call = lane.queue.poll() ?: return
            if (call.state != State.QUEUED) continue
            if (!call.needed()) {
                call.state = State.CANCELLED
                continue
            }
            if (!connectivity.online.value) {
                call.state = State.ENDED
                deliverLater(call, Outcome.Failure(OFFLINE))
                continue
            }
            lane.inProgress++
            if (rate != null) lane.starts.addLast(now)
            call.send(now)
        }
    }

    /** A pause of the server after an answer (NETW-9), from [now]. */
    private fun pauseAfter(server: Server, status: Int, headers: Map<String, String>, now: Long) {
        val retryAfter = headers.entries.firstOrNull { it.key.equals("retry-after", ignoreCase = true) }?.value
        val until = when (status) {
            429 -> retryAfterMs(retryAfter, now) ?: (now + PAUSE_429_MS)
            503 -> retryAfterMs(retryAfter, now)
            else -> null
        } ?: return
        if (until <= now) return
        val current = pausedUntil[server]
        if (current == null || until > current) {
            pausedUntil[server] = until
            pauseTimers.remove(server)?.cancel()
        }
    }

    private fun deliverLater(call: Call, outcome: Outcome) {
        platform.tasks.post("request failed: ${call.url}") { if (!closed && !call.dropped) call.onDone(outcome) }
    }

    // --- one request -------------------------------------------------------------------------------------------

    private inner class Call(
        val lane: Lane,
        val url: String,
        val headers: Map<String, String>,
        val priority: Int,
        val sequence: Long,
        val needed: () -> Boolean,
        val onDone: (Outcome) -> Unit
    ) : Cancellable,
        HttpEvents {
        var state = State.QUEUED
        var dropped = false
        private var engine: Cancellable? = null
        private var connectTimer: Cancellable? = null
        private var dataTimer: Cancellable? = null

        fun send(now: Long) {
            state = State.SENT
            active.add(this)
            val server = lane.server
            if (server == Server.SEARCH) {
                dataTimer = timer(SEARCH_COMPLETE_MS, "the answer of Photon is complete (NETW-6)")
            } else {
                connectTimer = timer(CONNECT_MS, "a connection to ${server.host} (NETW-6)")
                dataTimer = timer(dataMs(server), "data from ${server.host} (NETW-6)")
            }
            engine = platform.http.start(HttpRequest(url, "GET", headers), this)
        }

        private fun timer(ms: Long, label: String): Cancellable = platform.clock.schedule(ms, label) {
            if (state == State.SENT) {
                engine?.cancel()
                end(Outcome.Failure("timeout: no $label within ${ms / 1000} s"), null)
            }
        }

        override fun connected() {
            if (state != State.SENT) return
            connectTimer?.cancel()
            connectTimer = null
        }

        override fun firstByte() {
            if (state != State.SENT) return
            connectTimer?.cancel()
            connectTimer = null
            restartData()
        }

        override fun progress() {
            if (state == State.SENT) restartData()
        }

        private fun restartData() {
            if (lane.server == Server.SEARCH) return
            dataTimer?.cancel()
            dataTimer = timer(dataMs(lane.server), "data from ${lane.server.host} (NETW-6)")
        }

        override fun done(status: Int, headers: Map<String, String>, body: ByteArray) {
            if (state != State.SENT) return
            val lower = headers.entries.associate { it.key.lowercase(java.util.Locale.ROOT) to it.value }
            end(Outcome.Answer(status, lower, body), status)
        }

        override fun failed(reason: String) {
            if (state == State.SENT) end(Outcome.Failure(reason), null)
        }

        /** The request ended: its place in the lane is free, the pause applies, the caller hears, the lane goes on. */
        private fun end(outcome: Outcome, status: Int?) {
            state = State.ENDED
            stopTimers()
            active.remove(this)
            lane.inProgress--
            val now = platform.clock.nowMs()
            if (outcome is Outcome.Answer && status != null) pauseAfter(lane.server, status, outcome.headers, now)
            if (!closed) onDone(outcome)
            pump(lane.server)
        }

        private fun stopTimers() {
            connectTimer?.cancel()
            dataTimer?.cancel()
            connectTimer = null
            dataTimer = null
        }

        /** Ends the request without a word to the caller (the graph closes). */
        fun abandon() {
            if (state == State.SENT) engine?.cancel()
            stopTimers()
            state = State.CANCELLED
        }

        override fun cancel() {
            dropped = true
            when (state) {
                State.QUEUED -> {
                    state = State.CANCELLED
                    lane.queue.remove(this)
                }

                State.SENT -> {
                    state = State.CANCELLED
                    engine?.cancel()
                    stopTimers()
                    active.remove(this)
                    lane.inProgress--
                    pump(lane.server)
                }

                State.ENDED, State.CANCELLED -> Unit
            }
        }
    }

    companion object {
        /**
         * The app's identification (NETW-2): its version (D8 1), the `versionName` of `:app` as the
         * build gives it, and its application id (ANDROID-1), which NETW-2 names.
         */
        const val USER_AGENT = "Sunshine/${BuildConfig.APP_VERSION} (Android; com.sunshine.app)"

        /** NETW-4's limits of requests in progress, per server. */
        const val MAP_LIMIT = 20
        const val ELEVATION_LIMIT = 5
        const val REGION_LIMIT = 2
        const val SEARCH_LIMIT = 1

        /** Region downloads start at most this many requests per server in any second (NETW-4). */
        const val REGION_RATE = 5
        const val RATE_WINDOW_MS = 1_000L

        /** NETW-6's timeouts. */
        const val CONNECT_MS = 10_000L
        const val MAP_DATA_MS = 10_000L
        const val ELEVATION_DATA_MS = 20_000L
        const val SEARCH_COMPLETE_MS = 10_000L

        /** The pause after a 429 without a `Retry-After` (NETW-9). */
        const val PAUSE_429_MS = 5_000L

        /** The reason of a request that the device's being offline ended before it was sent. */
        const val OFFLINE = "offline"

        private val KINDS = mapOf(
            Server.MAP to setOf(Kind.MAP, Kind.REGION),
            Server.ELEVATION to setOf(Kind.ELEVATION, Kind.REGION),
            Server.SEARCH to setOf(Kind.SEARCH)
        )

        private fun dataMs(server: Server): Long = if (server == Server.MAP) MAP_DATA_MS else ELEVATION_DATA_MS

        /** The headers with the app's `User-Agent` in place of any other (NETW-2). */
        fun withUserAgent(headers: Map<String, String>): Map<String, String> =
            headers.filterKeys { !it.equals("user-agent", ignoreCase = true) } + ("User-Agent" to USER_AGENT)
    }
}

/**
 * The instant, in ms of the clock, that a `Retry-After` value gives (RFC 9110 10.2.3): a number of
 * seconds after [nowMs], or an HTTP date; null for no value or one that cannot be read.
 */
fun retryAfterMs(value: String?, nowMs: Long): Long? {
    val text = value?.trim() ?: return null
    if (text.isEmpty()) return null
    if (text.all { it in '0'..'9' }) {
        val seconds = text.toLongOrNull() ?: return null
        return nowMs + seconds * 1000
    }
    return httpDateMs(text)
}

/**
 * An HTTP date (RFC 9110 5.6.7) as ms since the epoch: the preferred form `Sun, 06 Nov 1994
 * 08:49:37 GMT`, and the obsolete RFC 850 and asctime forms; null for anything else.
 */
fun httpDateMs(value: String): Long? {
    val text = value.trim().replace(Regex("\\s+"), " ")
    try {
        return ZonedDateTime.parse(text, DateTimeFormatter.RFC_1123_DATE_TIME).toInstant().toEpochMilli()
    } catch (_: DateTimeParseException) {
        // One of the obsolete forms, below.
    }
    for (pattern in OBSOLETE_DATES) {
        try {
            val parsed = java.time.LocalDateTime.parse(text, pattern)
            return parsed.toInstant(java.time.ZoneOffset.UTC).toEpochMilli()
        } catch (_: DateTimeParseException) {
            // The next form.
        }
    }
    return null
}

/** RFC 850 (`Sunday, 06-Nov-94 08:49:37 GMT`) and asctime (`Sun Nov 6 08:49:37 1994`), in English. */
private val OBSOLETE_DATES: List<DateTimeFormatter> = listOf(
    java.time.format.DateTimeFormatterBuilder()
        .parseCaseInsensitive()
        .appendPattern("EEEE, dd-MMM-")
        .appendValueReduced(java.time.temporal.ChronoField.YEAR, 2, 2, 1950)
        .appendPattern(" HH:mm:ss 'GMT'")
        .toFormatter(java.util.Locale.ENGLISH),
    java.time.format.DateTimeFormatterBuilder()
        .parseCaseInsensitive()
        .appendPattern("EEE MMM d HH:mm:ss yyyy")
        .toFormatter(java.util.Locale.ENGLISH)
)
