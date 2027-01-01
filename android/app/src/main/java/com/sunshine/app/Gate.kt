package com.sunshine.app

import android.os.SystemClock
import java.io.IOException
import java.text.ParseException
import java.text.SimpleDateFormat
import java.util.Locale
import java.util.TimeZone
import java.util.concurrent.CopyOnWriteArraySet
import java.util.concurrent.Executors
import java.util.concurrent.ScheduledFuture
import java.util.concurrent.TimeUnit
import okhttp3.Call
import okhttp3.Callback
import okhttp3.Connection
import okhttp3.Dispatcher
import okhttp3.Dns
import okhttp3.EventListener
import okhttp3.Headers
import okhttp3.OkHttpClient
import okhttp3.Response
import okio.Buffer

/** What a server has said. Only an answer with the [status] 200 has its [body]. */
class Answer(val status: Int, val headers: Headers, val body: ByteArray)

/** At most so many requests begin in any time of this length. */
class Rate(val count: Int, val seconds: Long)

/**
 * At most this many requests in progress, and where there is a [rate], no more than it allows (NETW-4). One fails when
 * nothing has arrived for so long, or, where its answer must be complete by then, so long after its start (NETW-6).
 */
class Limits(val inProgress: Int, val timeoutSeconds: Long, val mustBeComplete: Boolean = false, val rate: Rate? = null)

/**
 * Sends every request to one server and keeps its limits (AD-4, NETW-1 to NETW-9). The website has the same gate in
 * `app/src/platform/gate.ts`, and the iPhone has it in `Gate.swift`.
 *
 * All its state belongs to one thread of its own, and so does what stands on it, such as a store.
 *
 * @param dns looks for a server's address
 */
class Gate(private val userAgent: String, private val limits: Limits, dns: Dns = Dns.SYSTEM) {
    inner class Request internal constructor() {
        internal lateinit var answered: (Answer?) -> Unit
        internal lateinit var call: Call
        internal var what: Any? = null
        internal var watch: ScheduledFuture<*>? = null
        internal var isAnswered = false
        /** When it was asked for, and when it began. */
        internal var askedAt = 0L
        internal var startedAt = 0L
        @Volatile internal var heardAt = 0L
        @Volatile internal var isConnected = false

        /** Whether nobody needs its answer any more. */
        @Volatile
        var isDropped = false
            private set

        /**
         * Sends it as soon as the limits allow it. [answered] gets what the server says, or nothing for a failure, on the
         * gate's thread. A request that was dropped on its way gets its answer, too, if that has arrived.
         *
         * @param what what it asks for, for [isAskedFor]
         */
        fun send(message: okhttp3.Request.Builder, what: Any? = null, answered: (Answer?) -> Unit) {
            prepare(message, what, answered)
            askedAt = SystemClock.elapsedRealtimeNanos()
            waiting.addLast(this)
            pump()
        }

        internal fun prepare(message: okhttp3.Request.Builder, what: Any?, answered: (Answer?) -> Unit) {
            this.what = what
            this.answered = answered
            call = client.newCall(message.header("User-Agent", userAgent).tag(Request::class.java, this).build())
        }

        /** Drops it when it is no longer needed. One that still waits is never sent. */
        fun drop() {
            isDropped = true
            execute {
                val isDownload = this in downloads
                if (waiting.remove(this)) watchRate()
                if (this !in inProgress && !isDownload) return@execute
                // First this, since the end of one lets the next one begin.
                call.cancel()
                end(this)
                if (isDownload) download()
            }
        }
    }

    private val thread = Executors.newSingleThreadScheduledExecutor()
    private val waiting = ArrayDeque<Request>()
    private val inProgress = mutableSetOf<Request>()
    /** When the last ones began, for the rate: at most as many as it allows at once. */
    private val starts = ArrayDeque<Long>()
    /** Since when the rate has held the waiting requests back. It lets single ones through in between. */
    private var heldSince: Long? = null
    private var slowedWakeUp: ScheduledFuture<*>? = null
    /** Those of a download that are in progress. They have limits of their own, so that nothing else waits for them. */
    private val downloads = mutableSetOf<Request>()
    /** When the last one of them began, and until when the download waits by itself. */
    private var lastDownloadAt = Long.MIN_VALUE / 2
    private var downloadsHeldUntil = 0L
    private var downloadWakeUp: ScheduledFuture<*>? = null
    /** On the clock that also runs while the phone sleeps. */
    private var pausedUntil = 0L
    private var wakeUp: ScheduledFuture<*>? = null

    private val client =
        OkHttpClient.Builder()
            // The gate alone sets the limit. The client also counts the requests that have failed here and still look for the
            // server's address.
            .dispatcher(
                Dispatcher().apply {
                    maxRequests = Int.MAX_VALUE
                    maxRequestsPerHost = Int.MAX_VALUE
                },
            )
            .dns(dns)
            // Only a backstop: the gate watches the time itself.
            .connectTimeout(30, TimeUnit.SECONDS)
            .readTimeout(30, TimeUnit.SECONDS)
            // All requests share one connection. When the phone changes its network, the old one is dead, and only a
            // ping without an answer makes the client open a new one.
            .pingInterval(10, TimeUnit.SECONDS)
            .eventListener(
                object : EventListener() {
                    override fun connectionAcquired(call: Call, connection: Connection) {
                        call.request().tag(Request::class.java)!!.isConnected = true
                    }
                },
            )
            // No request goes to a server that the gate does not know.
            .followRedirects(false)
            // The client repeats a 503 with this header by itself. For the gate, it is the same as none.
            .addNetworkInterceptor { chain ->
                val response = chain.proceed(chain.request())
                if (response.header("Retry-After") != "0") response
                else response.newBuilder().removeHeader("Retry-After").build()
            }
            .build()

    /** Whether the rate has held a request back for 2 s that is still needed (STATE-2). */
    @Volatile
    var isSlowed = false
        private set

    /** Called at every change of [isSlowed], on the gate's thread. */
    val slowedListeners = CopyOnWriteArraySet<() -> Unit>()

    /** Begins a request on the gate's thread, unless it is dropped by then. [begin] sends it, or finds that there is no need to. */
    fun ask(begin: (Request) -> Unit): Request {
        val request = Request()
        execute { if (!request.isDropped) begin(request) }
        return request
    }

    /** Runs something on the gate's thread, after everything that was asked for before. */
    fun execute(run: () -> Unit) = thread.execute(run)

    /**
     * Whether a request for this, that isn't one of a download, waits or is in progress. A server of regions has only one kind of
     * tile, so the place of a tile says enough.
     */
    fun isAskedFor(what: Any) = waiting.any { it.what == what } || inProgress.any { it.what == what }

    /** What the downloads do when one may begin a request: it calls [sendDownload] and says so, or has none to send now. */
    val beginDownload = mutableListOf<() -> Boolean>()

    /** Lets a download begin as many requests as the limits allow, now and later on (NETW-4). */
    fun download() {
        downloadWakeUp?.cancel(false)
        while (downloads.size < DOWNLOADS_IN_PROGRESS) {
            val next = maxOf(pausedUntil, downloadsHeldUntil, lastDownloadAt + BETWEEN_DOWNLOADS_NANOS)
            val pause = next - SystemClock.elapsedRealtimeNanos()
            if (pause > 0) {
                downloadWakeUp = thread.schedule(::download, pause, TimeUnit.NANOSECONDS)
                return
            }
            if (beginDownload.none { it() }) return
        }
    }

    /** Sends a request of a download at once. [answered] is as in [Request.send]. */
    fun sendDownload(message: okhttp3.Request.Builder, answered: (Answer?) -> Unit): Request {
        lastDownloadAt = SystemClock.elapsedRealtimeNanos()
        return Request().also {
            it.prepare(message, null, answered)
            downloads += it
            start(it)
        }
    }

    /** Lets no download begin a request for so long from now, of no kind of tile: a server in trouble is left alone (NETW-8). */
    fun holdDownloads(nanos: Long) {
        downloadsHeldUntil = SystemClock.elapsedRealtimeNanos() + nanos
    }

    private fun pump() {
        sendWaiting()
        watchRate()
    }

    private fun sendWaiting() {
        wakeUp?.cancel(false)
        while (waiting.isNotEmpty() && inProgress.size < limits.inProgress) {
            val now = SystemClock.elapsedRealtimeNanos()
            val pause = maxOf(pausedUntil, freeFrom()) - now
            if (pause > 0) {
                wakeUp = thread.schedule(::pump, pause, TimeUnit.NANOSECONDS)
                return
            }
            if (limits.rate != null) {
                if (starts.size == limits.rate.count) starts.removeFirst()
                starts.addLast(now)
            }
            val next = waiting.removeFirst()
            next.startedAt = now
            inProgress += next
            start(next)
        }
    }

    /** When the rate allows the next request. */
    private fun freeFrom(): Long {
        val rate = limits.rate
        if (rate == null || starts.size < rate.count) return 0
        return starts.first() + TimeUnit.SECONDS.toNanos(rate.seconds)
    }

    private fun watchRate() {
        slowedWakeUp?.cancel(false)
        val now = SystemClock.elapsedRealtimeNanos()
        val first = waiting.firstOrNull()
        var left = Long.MAX_VALUE
        if (first == null || freeFrom() <= now) heldSince = null
        else {
            val since = heldSince ?: now
            heldSince = since
            // The first request has waited the longest.
            left = maxOf(first.askedAt, since) + SLOWED_NANOS - now
            if (left > 0) slowedWakeUp = thread.schedule(::watchRate, left, TimeUnit.NANOSECONDS)
        }
        if (isSlowed == left <= 0) return
        isSlowed = left <= 0
        slowedListeners.forEach { it() }
    }

    private fun start(request: Request) {
        request.heardAt = System.nanoTime()
        watch(request)
        request.call.enqueue(
            object : Callback {
                override fun onFailure(call: Call, e: IOException) = execute { answered(request, null) }

                override fun onResponse(call: Call, response: Response) {
                    val answer = response.use { read(request, it) }
                    execute {
                        obeyPause(response)
                        answered(request, answer)
                    }
                }
            },
        )
    }

    /** The whole answer, or nothing when it breaks off. Runs on a thread of the network. */
    private fun read(request: Request, response: Response): Answer? {
        val body = Buffer()
        hear(request)
        if (response.code == 200) {
            try {
                while (response.body.source().read(body, PART_BYTES) >= 0) hear(request)
            } catch (_: IOException) {
                return null
            }
        }
        return Answer(response.code, response.headers, body.readByteArray())
    }

    private fun hear(request: Request) {
        if (!limits.mustBeComplete) request.heardAt = System.nanoTime()
    }

    /** Only the first answer counts: a request whose time is over still hears from its call later. */
    private fun answered(request: Request, answer: Answer?) {
        if (request.isAnswered) return
        request.isAnswered = true
        end(request)
        request.answered(answer)
    }

    private fun end(request: Request) {
        if (!inProgress.remove(request) && !downloads.remove(request)) return
        // Without a connection, the server has seen nothing of it. Else the repeats without a network would use up the rate for the
        // time after its return.
        if (!request.isConnected) starts.remove(request.startedAt)
        request.watch?.cancel(false)
        pump()
    }

    /**
     * Fails the request when its time is over, or when it gets no connection. It doesn't wait for the call to end, because
     * nothing stops one that looks for the server's address.
     */
    private fun watch(request: Request) {
        val limit = if (request.isConnected) limits.timeoutSeconds else CONNECT_SECONDS
        val left = request.heardAt + TimeUnit.SECONDS.toNanos(limit) - System.nanoTime()
        if (left > 0) {
            request.watch = thread.schedule({ watch(request) }, left, TimeUnit.NANOSECONDS)
            return
        }
        request.call.cancel()
        answered(request, null)
    }

    /** NETW-9 */
    private fun obeyPause(response: Response) {
        if (response.code != 429 && response.code != 503) return
        val asked = response.header("Retry-After")?.let(::retryAfterNanos)
        val pause = asked ?: if (response.code == 429) DEFAULT_PAUSE_NANOS else return
        pausedUntil = maxOf(pausedUntil, SystemClock.elapsedRealtimeNanos() + minOf(pause, LONGEST_PAUSE_NANOS))
    }

    /** `Retry-After` in seconds or as a date (RFC 9110). */
    private fun retryAfterNanos(value: String): Long? {
        value.toLongOrNull()?.let { if (it >= 0) return TimeUnit.SECONDS.toNanos(it) }
        val format = SimpleDateFormat("EEE, dd MMM yyyy HH:mm:ss 'GMT'", Locale.US)
        format.timeZone = TimeZone.getTimeZone("GMT")
        return try {
            format.parse(value)?.let { TimeUnit.MILLISECONDS.toNanos(it.time - System.currentTimeMillis()) }
        } catch (_: ParseException) {
            null
        }
    }

    private companion object {
        /** NETW-6: a request fails when it has no connection after this long. */
        const val CONNECT_SECONDS = 10L

        /** STATE-2 */
        val SLOWED_NANOS = TimeUnit.SECONDS.toNanos(2)

        /** NETW-4: of a download. */
        const val DOWNLOADS_IN_PROGRESS = 2

        /** NETW-4: so far apart, at most 5 of them begin in any second. */
        val BETWEEN_DOWNLOADS_NANOS = TimeUnit.MILLISECONDS.toNanos(200)

        /** NETW-9: the pause after a 429 without `Retry-After`. */
        val DEFAULT_PAUSE_NANOS = TimeUnit.SECONDS.toNanos(5)

        /** Far beyond the life of the app, and far from the end of the numbers. */
        val LONGEST_PAUSE_NANOS = TimeUnit.DAYS.toNanos(365)

        const val PART_BYTES = 8192L
    }
}
