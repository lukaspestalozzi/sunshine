package sunshine.app.data

import sunshine.app.platform.Cancellable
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
    /** An answer of the server, whole: its status, headers and body. */
    class Answer(val status: Int, val headers: Map<String, String>, val body: ByteArray) : Outcome

    /** No answer: a network error, a timeout of NETW-6, offline. */
    class Failure(val reason: String) : Outcome
}

/**
 * Every request of the app (NETW-1 to NETW-9, design D4.7): per server the limits of NETW-4, the
 * timeouts of NETW-6 as timers on the app's clock, retries only as NETW-8 says, a server's pause
 * (NETW-9), the header of NETW-2. A held request has not failed; cancelled, it is dropped unsent.
 * Package 17 writes the body; until then no request is sent and none ends.
 */
class Scheduler(private val platform: Platform, private val connectivity: Connectivity) : AppService {
    /** Sends a request when the limits allow; [onDone] runs on the main thread, once, unless cancelled. */
    fun request(server: Server, kind: Kind, url: String, headers: Map<String, String>, onDone: (Outcome) -> Unit): Cancellable =
        Cancellable {}
}
