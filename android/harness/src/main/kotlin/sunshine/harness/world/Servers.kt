package sunshine.harness.world

import java.util.Locale
import sunshine.app.platform.Cancellable
import sunshine.app.platform.HttpEvents
import sunshine.app.platform.HttpRequest
import sunshine.harness.app.SimulatedClock

/**
 * The three simulated servers of SRC-1 (STEPS.md 4.2, design D5.4). `SimulatedHttp` hands every
 * request of the app here. The servers log it, ask the [Rules] for a [Plan] and carry it out on
 * S:
 *
 * - an answer arrives whole, headers and body together, at the instant of sending plus the plan's
 *   delay: `connected`, `firstByte` and `done` (an answer after a delay: `connected` at once, the
 *   rest when it is due);
 * - a held request is connected and gets nothing until [release] (step 13), a cancellation or a
 *   timeout of the app;
 * - a request that is not accepted gets no event at all: the app's own connection timeout acts;
 * - a network error fails it at once;
 * - while the device is offline or has no internet, every request fails at once and reaches no
 *   server; a request to any other host fails at once and fails the scenario (4.7).
 *
 * Every event is a timer on S (the world's due instants are the clock's, in one queue), so that
 * events due at one instant come in the order in which they were scheduled, which for answers is
 * the order of sending (5.4). After each event the timer throws [Yield]: the clock keeps the
 * timers not yet fired, and the harness delivers the next one after the main thread has handled
 * this one, so each answer is complete before the next arrives. Work that an answer starts on the
 * app's pools may still run when the next one arrives; the wait for idle after the instant's
 * events covers it (STEPS.md 5.4, design D5.4).
 */
class Servers(private val world: World) {
    private val held = ArrayList<Exchange>()

    /**
     * The self-test's own plans, for the harness's proofs (`StubApp`): consulted before the [Rules],
     * a null answer leaves the request to them. Null in every scenario of the specs.
     */
    @Volatile var override: ((LoggedRequest, Boolean) -> Plan?)? = null

    private fun planFor(request: LoggedRequest, released: Boolean): Plan =
        override?.invoke(request, released) ?: world.rules.plan(request, released)

    /** Thrown by an event's timer after it has run, so that the harness waits for idle before the next one. */
    class Yield : RuntimeException("an event of the simulated servers was delivered") {
        override fun fillInStackTrace(): Throwable = this
    }

    /** One request and what is left to happen to it. */
    private inner class Exchange(val request: LoggedRequest, val events: HttpEvents) {
        val timers = ArrayList<Cancellable>()

        @Volatile var cancelled = false

        fun at(dueMs: Long, label: String, action: () -> Unit) {
            val clock = world.clock.s
            val delay = (dueMs - clock.nowMs()).coerceAtLeast(0)
            val timer = clock.schedule(delay, "server: $label ${request.url}") {
                if (!cancelled) {
                    action()
                    throw Yield()
                }
            }
            synchronized(timers) { timers.add(timer) }
        }

        fun cancel() {
            cancelled = true
            synchronized(timers) { timers.forEach { it.cancel() } }
            synchronized(held) { held.remove(this) }
            request.finish(RequestEnd.Cancelled, world.clock.s.nowMs())
        }
    }

    /** Takes a request of the app (from any thread); its events reach [events] on the main thread. */
    fun start(http: HttpRequest, events: HttpEvents): Cancellable {
        val clock: SimulatedClock = world.clock.s
        val now = clock.nowMs()
        val request = world.log.add(now, http.url, http.method, http.headers)
        val exchange = Exchange(request, events)
        val cancellable = Cancellable { exchange.cancel() }
        if (request.server == null) {
            world.fault("the app sent a request to another host than the three servers: ${http.method} ${http.url} (STEPS.md 4.7)")
            fail(exchange, now, RequestEnd.Failure("refused: no server of SRC-1"))
            return cancellable
        }
        when (world.network) {
            World.Network.OFFLINE -> {
                fail(exchange, now, RequestEnd.Offline)
                return cancellable
            }

            World.Network.NO_INTERNET -> {
                fail(exchange, now, RequestEnd.Failure("no internet access"))
                return cancellable
            }

            World.Network.ONLINE -> Unit
        }
        carryOut(exchange, planFor(request, released = false), now)
        return cancellable
    }

    /**
     * Step 13: the requests that [server] holds are answered now, by their other rules ([Rules.plan]
     * with `released`), in the order of sending. An answer that a delay puts later than now comes
     * at its sending plus the delay.
     */
    fun release(server: String) {
        val now = world.clock.s.nowMs()
        val released = synchronized(held) { held.filter { it.request.server == server }.also { held.removeAll(it.toSet()) } }
        for (exchange in released.sortedBy { it.request.number }) {
            val plan = planFor(exchange.request, released = true)
            check(plan.outcome !is Outcome.Held) { "a released request was held again: ${exchange.request.url}" }
            carryOut(exchange, plan, now, connected = true)
        }
    }

    /** The requests that are held now, in the order of sending. */
    fun heldRequests(): List<LoggedRequest> = synchronized(held) { held.map { it.request } }

    private fun carryOut(exchange: Exchange, plan: Plan, now: Long, connected: Boolean = false) {
        val request = exchange.request
        when (val outcome = plan.outcome) {
            is Outcome.Answer -> {
                val due = maxOf(now, request.sentMs + plan.delayMs)
                if (due == now && !connected) {
                    exchange.at(due, "answer ${outcome.status}") {
                        exchange.events.connected()
                        deliver(exchange, outcome)
                    }
                } else {
                    if (!connected) exchange.at(now, "connected") { exchange.events.connected() }
                    exchange.at(due, "answer ${outcome.status}") { deliver(exchange, outcome) }
                }
            }

            Outcome.Held -> {
                if (!connected) exchange.at(now, "connected") { exchange.events.connected() }
                synchronized(held) { held.add(exchange) }
            }

            Outcome.NotAccepted -> Unit

            is Outcome.NetworkError -> fail(exchange, now, RequestEnd.Failure(outcome.reason))
        }
    }

    private fun deliver(exchange: Exchange, answer: Outcome.Answer) {
        val headers = answer.headers.entries.associate { it.key.lowercase(Locale.ROOT) to it.value }
        exchange.request.finish(RequestEnd.Answer(answer.status), world.clock.s.nowMs())
        exchange.events.firstByte()
        exchange.events.done(answer.status, headers, answer.body)
    }

    private fun fail(exchange: Exchange, now: Long, end: RequestEnd) {
        val reason = when (end) {
            is RequestEnd.Failure -> end.reason
            RequestEnd.Offline -> "offline"
            else -> end.toString()
        }
        exchange.at(now, "failure") {
            exchange.request.finish(end, world.clock.s.nowMs())
            exchange.events.failed(reason)
        }
    }

    /**
     * The answer of the defaults of STEPS.md 4.1: a map tile, a white PNG of 256 × 256 px without
     * caching headers; an elevation tile from the terrain (`Terrain.answer`: 404, or 500 where unavailable); a search,
     * no places with `Cache-Control: max-age=3600`. Every answer carries
     * `Access-Control-Allow-Origin: *` and its content type. An address that names nothing that
     * the server publishes gets 404.
     */
    fun defaultAnswer(request: LoggedRequest): Outcome.Answer = when (request.server) {
        MAP -> request.tile?.let { Outcome.Answer(200, headers("image/png"), whiteTile) } ?: notFound()

        ELEVATION -> request.tile?.let { world.terrain.answer(it) } ?: notFound()

        SEARCH ->
            if (request.url.substringBefore('?').removePrefix("https://$SEARCH").trimEnd('/') == "/api") {
                Outcome.Answer(200, headers("application/json") + ("Cache-Control" to "max-age=3600"), EMPTY_PLACES)
            } else {
                notFound()
            }

        else -> notFound()
    }

    private fun notFound() = Outcome.Answer(404, headers("text/plain"), ByteArray(0))

    companion object {
        const val MAP = "tile.opentopomap.org"
        const val ELEVATION = "tiles.mapterhorn.com"
        const val SEARCH = "photon.komoot.io"

        /** The three servers of SRC-1. */
        val ALL = listOf(MAP, ELEVATION, SEARCH)

        /** A map tile's side in px (SRC-1). */
        const val MAP_TILE_PX = 256

        /** The default map tile (STEPS.md 4.1): opaque white, encoded once. */
        val whiteTile: ByteArray by lazy { Png.uniform(MAP_TILE_PX, MAP_TILE_PX, 0xFFFFFF) }

        /** The default search answer: an empty GeoJSON `FeatureCollection`. */
        val EMPTY_PLACES: ByteArray = """{"type":"FeatureCollection","features":[]}""".toByteArray(Charsets.UTF_8)

        /** The headers of every answer (4.1): the content type and `Access-Control-Allow-Origin: *`. */
        fun headers(contentType: String): Map<String, String> = linkedMapOf(
            "Content-Type" to contentType,
            "Access-Control-Allow-Origin" to "*"
        )
    }
}

/** What a server does with one request (STEPS.md 6.2): its outcome and, for an answer, its delay on S. */
data class Plan(val outcome: Outcome, val delayMs: Long = 0)

/** The outcome of a request (STEPS.md 6.2). */
sealed interface Outcome {
    /** An answer: status, headers (any letter case; the app receives them in lower case), body. */
    class Answer(val status: Int, val headers: Map<String, String>, val body: ByteArray) : Outcome {
        override fun toString() = "HTTP $status (${body.size} bytes)"
    }

    /** The server takes the request and sends nothing until step 13 (step 10). */
    data object Held : Outcome

    /** No connection is made (step 11). */
    data object NotAccepted : Outcome

    /** The request fails at once without an answer (step 12). */
    data class NetworkError(val reason: String = "network error") : Outcome
}
