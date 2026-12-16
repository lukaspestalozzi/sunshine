package sunshine.app.platform

/**
 * The app's HTTP (design D5.1, D5.5): one request, its events and its end. The app's own
 * scheduler (NETW-4 to NETW-9) decides when a request starts and when it times out, on S; an
 * engine only carries it. In use it is [OkHttpEngine]; in a scenario run the harness's simulated
 * servers answer (STEPS 4.2).
 */
interface HttpEngine {
    /** Sends [request]; its events reach [events] on the main thread. After cancel, no event comes. */
    fun start(request: HttpRequest, events: HttpEvents): Cancellable
}

/** A request as the app sends it: the address as sent, the method, the headers (NETW-2). */
data class HttpRequest(val url: String, val method: String = "GET", val headers: Map<String, String> = emptyMap())

/**
 * The events of one request, on the main thread, in this order: [connected], [firstByte], then
 * [done] or [failed]; [failed] may come at any point instead of the rest. The timers of NETW-6 use
 * [connected] and [firstByte].
 */
interface HttpEvents {
    fun connected()

    fun firstByte()

    /**
     * More of the body has arrived after [firstByte] (package 17): NETW-6's "no data for 10 s" counts
     * from the last data. An engine that delivers the answer whole never calls it.
     */
    fun progress() {}

    /** The whole answer: its status, its headers (names in lower case) and its body. */
    fun done(status: Int, headers: Map<String, String>, body: ByteArray)

    /** A failure without an answer: no connection, an error of the network, a broken body. */
    fun failed(reason: String)
}
