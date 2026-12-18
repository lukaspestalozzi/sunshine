package sunshine.app.platform

import java.io.IOException
import java.util.Locale
import java.util.concurrent.TimeUnit
import okhttp3.Call
import okhttp3.Callback
import okhttp3.Connection
import okhttp3.Dispatcher
import okhttp3.EventListener
import okhttp3.Interceptor
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.Response
import okio.Buffer

/**
 * The real HTTP engine over OkHttp (design D5.5): no cache, no retries, no redirects to other
 * hosts (and none from HTTPS to HTTP), call and read timeouts of 60 s as backstops behind the
 * app's own timers (NETW-6), events from an `EventListener`, posted to the main thread through
 * [tasks].
 *
 * - **Headers**: the request's own, sent as they are; its `User-Agent` (NETW-2) replaces OkHttp's.
 * - **Events**: [HttpEvents.connected] once a connection is had (new or pooled),
 *   [HttpEvents.firstByte] when the answer's headers begin, [HttpEvents.progress] as the body
 *   arrives (at most every [PROGRESS_MS] of real time), then [HttpEvents.done] with the whole body
 *   or [HttpEvents.failed]. OkHttp's own concurrency limits are lifted: the app's scheduler keeps
 *   those of NETW-4.
 * - **Cancel**: the call is cancelled, and no event reaches the app afterwards.
 */
class OkHttpEngine(private val tasks: Tasks, backstopMs: Long = BACKSTOP_MS) : HttpEngine {
    /** What one call reports, found by the call's request tag. */
    private inner class Exchange(val events: HttpEvents, val host: String) {
        @Volatile var cancelled = false
        private var connected = false
        private var firstByte = false

        fun post(what: String, event: HttpEvents.() -> Unit) {
            if (cancelled) return
            tasks.post("http: $what") { if (!cancelled) events.event() }
        }

        /** On OkHttp's thread of the call. */
        fun connection() {
            if (connected) return
            connected = true
            post("connected") { connected() }
        }

        /** On OkHttp's thread of the call. */
        fun headers() {
            if (firstByte) return
            if (!connected) connection()
            firstByte = true
            post("first byte") { firstByte() }
        }
    }

    private val client: OkHttpClient =
        OkHttpClient.Builder()
            .cache(null)
            .retryOnConnectionFailure(false)
            .followRedirects(true)
            .followSslRedirects(false)
            .connectTimeout(backstopMs, TimeUnit.MILLISECONDS)
            .readTimeout(backstopMs, TimeUnit.MILLISECONDS)
            .writeTimeout(backstopMs, TimeUnit.MILLISECONDS)
            .callTimeout(backstopMs, TimeUnit.MILLISECONDS)
            .dispatcher(
                Dispatcher().apply {
                    maxRequests = MAX_CALLS
                    maxRequestsPerHost = MAX_CALLS
                }
            )
            .addNetworkInterceptor(SameHost)
            .eventListenerFactory { call -> Listener(call.request().tag(Exchange::class.java)) }
            .build()

    override fun start(request: HttpRequest, events: HttpEvents): Cancellable {
        val built = try {
            Request.Builder().url(request.url).method(request.method, null).apply {
                for ((name, value) in request.headers) header(name, value)
            }
        } catch (e: IllegalArgumentException) {
            val failed = Exchange(events, "")
            failed.post("failed") { failed("the request cannot be sent: ${e.message}") }
            return Cancellable { failed.cancelled = true }
        }
        val host = request.url.substringAfter("://").substringBefore('/').substringBefore(':').lowercase(Locale.ROOT)
        val exchange = Exchange(events, host)
        val call = client.newCall(built.tag(Exchange::class.java, exchange).tag(Origin::class.java, Origin(host)).build())
        call.enqueue(Reader(exchange))
        return Cancellable {
            exchange.cancelled = true
            call.cancel()
        }
    }

    /** The host of the request as the app made it; a redirect stays on it (D5.5). */
    private class Origin(val host: String)

    private object SameHost : Interceptor {
        override fun intercept(chain: Interceptor.Chain): Response {
            val origin = chain.request().tag(Origin::class.java)
            if (origin != null && !chain.request().url.host.equals(origin.host, ignoreCase = true)) {
                throw IOException("a redirect to another host (${chain.request().url.host}) is not followed")
            }
            return chain.proceed(chain.request())
        }
    }

    private class Listener(private val exchange: OkHttpEngine.Exchange?) : EventListener() {
        override fun connectionAcquired(call: Call, connection: Connection) {
            exchange?.connection()
        }

        override fun responseHeadersStart(call: Call) {
            exchange?.headers()
        }
    }

    /** Reads the answer whole on OkHttp's thread, telling of its progress. */
    private inner class Reader(private val exchange: Exchange) : Callback {
        override fun onFailure(call: Call, e: IOException) {
            exchange.post("failed") { failed(reason(e)) }
        }

        override fun onResponse(call: Call, response: Response) {
            response.use {
                exchange.headers()
                val headers = LinkedHashMap<String, String>()
                for (name in response.headers.names()) {
                    headers[name.lowercase(Locale.ROOT)] = response.headers.values(name).joinToString(", ")
                }
                val body = Buffer()
                try {
                    val source = response.body.source()
                    var lastProgress = System.nanoTime()
                    while (!exchange.cancelled) {
                        val read = source.read(body, CHUNK)
                        if (read < 0) break
                        if (body.size > MAX_BODY) throw IOException("the answer is larger than $MAX_BODY bytes")
                        val now = System.nanoTime()
                        if (now - lastProgress >= PROGRESS_MS * NANOS_PER_MS) {
                            lastProgress = now
                            exchange.post("progress") { progress() }
                        }
                    }
                } catch (e: IOException) {
                    exchange.post("failed") { failed(reason(e)) }
                    return
                }
                val bytes = body.readByteArray()
                exchange.post("done") { done(response.code, headers, bytes) }
            }
        }
    }

    companion object {
        /** The engine's own timeouts, only backstops behind the app's (NETW-6). */
        const val BACKSTOP_MS = 60_000L

        /** At most this often a body's progress is told, in real time. */
        const val PROGRESS_MS = 250L

        /** No answer of the three servers comes near this (tiles of a few 100 KiB, Photon's 10 results). */
        const val MAX_BODY = 16L * 1024 * 1024

        private const val CHUNK = 8_192L
        private const val MAX_CALLS = 256
        private const val NANOS_PER_MS = 1_000_000L

        private fun reason(e: IOException): String = e.message?.let { "${e.javaClass.simpleName}: $it" } ?: e.javaClass.simpleName
    }
}
