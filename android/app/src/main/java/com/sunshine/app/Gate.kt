package com.sunshine.app

import android.os.SystemClock
import java.io.IOException
import java.text.ParseException
import java.text.SimpleDateFormat
import java.util.Locale
import java.util.TimeZone
import java.util.concurrent.Executors
import java.util.concurrent.ScheduledFuture
import java.util.concurrent.TimeUnit
import okhttp3.Call
import okhttp3.Callback
import okhttp3.Connection
import okhttp3.Dispatcher
import okhttp3.EventListener
import okhttp3.OkHttpClient
import okhttp3.Response
import okio.Buffer

/** Where a tile came from: whether a request was needed for it. */
enum class Origin {
    NETWORK,
    STORAGE,
}

sealed interface TileAnswer {
    class Tile(val data: ByteArray, val origin: Origin) : TileAnswer

    /** The server has no such tile: a 404, and nothing else (NETW-6). */
    data object NotPublished : TileAnswer

    data object Unavailable : TileAnswer
}

/** At most this many requests in progress (NETW-4). One fails when nothing has arrived for so long (NETW-6). */
class Limits(val inProgress: Int, val silenceSeconds: Long)

/**
 * Gives the tiles of a server: from the [store] where it may, else from the server, whose limits it keeps (AD-4,
 * NETW-1 to NETW-9). The website has the same gate without a store in `app/src/platform/gate.ts`, and the iPhone has
 * it in `Gate.swift`.
 *
 * All its state belongs to one thread of its own, and all answers come on that thread.
 */
class Gate(
    private val userAgent: String,
    private val server: Server,
    private val address: String,
    private val store: TileStore,
    private val isOnline: () -> Boolean,
) {
    private val limits = server.limits

    inner class Request internal constructor(internal val id: TileId, internal val answer: (TileAnswer) -> Unit) {
        /** The tile in the store, whose time has run out. */
        internal var kept: KeptTile? = null
        internal var call: Call? = null
        internal var silence: ScheduledFuture<*>? = null
        @Volatile internal var heardAt = 0L
        @Volatile internal var isConnected = false
        @Volatile internal var isDropped = false

        /** Drops the request when it is no longer needed. One that still waits is never sent. */
        fun drop() {
            isDropped = true
            thread.execute {
                waiting.remove(this)
                if (end(this)) call?.cancel()
            }
        }
    }

    private val thread = Executors.newSingleThreadScheduledExecutor()
    private val waiting = ArrayDeque<Request>()
    private val inProgress = mutableSetOf<Request>()
    /** On the clock that also runs while the phone sleeps. */
    private var pausedUntil = 0L
    private var wakeUp: ScheduledFuture<*>? = null

    private val client =
        OkHttpClient.Builder()
            // More than the gate lets through, so that the gate alone sets the limit.
            .dispatcher(Dispatcher().apply { maxRequestsPerHost = 2 * limits.inProgress })
            // Only a backstop: the gate watches the time itself.
            .connectTimeout(30, TimeUnit.SECONDS)
            .readTimeout(30, TimeUnit.SECONDS)
            // All tiles share one connection. When the phone changes its network, the old one is dead, and only a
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

    /** Gets a tile as soon as the limits allow it. [answer] is called once, unless the request is dropped. */
    fun get(id: TileId, answer: (TileAnswer) -> Unit): Request {
        val request = Request(id, answer)
        thread.execute {
            if (request.isDropped) return@execute
            val kept = store.find(id)
            if (kept != null && (System.currentTimeMillis() < kept.freshUntil || !isOnline())) {
                answer(kept.answer(Origin.STORAGE))
            } else {
                // Without a kept tile the server is asked offline, too, in case the phone is wrong about its network.
                request.kept = kept
                waiting.addLast(request)
                pump()
            }
        }
        return request
    }

    /** Keeps at most this much from now on. */
    fun limitKept(bytes: Long) =
        thread.execute {
            store.limitBytes = bytes
            shrink()
        }

    /** In steps, so that tiles can be had in between. */
    private fun shrink() {
        if (store.shrink()) thread.execute(::shrink)
    }

    /** Removes all kept tiles. [answer] is called with whether that worked. */
    fun clearKept(answer: (Boolean) -> Unit) = thread.execute { answer(store.clear()) }

    private fun pump() {
        wakeUp?.cancel(false)
        while (waiting.isNotEmpty() && inProgress.size < limits.inProgress) {
            val pause = pausedUntil - SystemClock.elapsedRealtimeNanos()
            if (pause > 0) {
                wakeUp = thread.schedule(::pump, pause, TimeUnit.NANOSECONDS)
                return
            }
            send(waiting.removeFirst())
        }
    }

    private fun send(request: Request) {
        val (z, x, y) = request.id
        val message =
            okhttp3.Request.Builder()
                .url("$address/$z/$x/$y.${server.type}")
                .header("User-Agent", userAgent)
                .tag(Request::class.java, request)
        val etag = request.kept?.etag
        val lastModified = request.kept?.lastModified
        if (etag != null) message.header("If-None-Match", etag)
        else if (lastModified != null) message.header("If-Modified-Since", lastModified)
        val call = client.newCall(message.build())
        request.call = call
        request.heardAt = System.nanoTime()
        inProgress += request
        watch(request)
        call.enqueue(
            object : Callback {
                override fun onFailure(call: Call, e: IOException) = answered(request, null, null)

                override fun onResponse(call: Call, response: Response) =
                    answered(request, response, response.use { read(request, it) })
            },
        )
    }

    /** What the server says about the tile, or nothing for a failure (NETW-6). Runs on a thread of the network. */
    private fun read(request: Request, response: Response): KeptTile? {
        request.heardAt = System.nanoTime()
        return when (response.code) {
            200 ->
                try {
                    val tile = Buffer()
                    while (response.body.source().read(tile, PART_BYTES) >= 0) request.heardAt = System.nanoTime()
                    val data = tile.readByteArray()
                    if (server.isPicture(data)) {
                        KeptTile(data, freshUntil(response), response.header("ETag"), response.header("Last-Modified"))
                    } else {
                        null
                    }
                } catch (_: IOException) {
                    null
                }
            304 ->
                request.kept?.let {
                    val lastModified = response.header("Last-Modified") ?: it.lastModified
                    KeptTile(it.data, freshUntil(response), response.header("ETag") ?: it.etag, lastModified)
                }
            404 -> KeptTile(null, freshUntil(response), null, null)
            else -> null
        }
    }

    /** NETW-5 */
    private fun freshUntil(response: Response): Long {
        val now = System.currentTimeMillis()
        val maxAge = response.cacheControl.maxAgeSeconds
        if (maxAge >= 0) return now + TimeUnit.SECONDS.toMillis(maxAge - (response.header("Age")?.toLongOrNull() ?: 0))
        if (response.header("Expires") == null) return now + DEFAULT_FRESH_MS
        // What is no date, such as 0, is in the past (RFC 9111).
        return response.headers.getDate("Expires")?.time ?: now
    }

    private fun answered(request: Request, response: Response?, tile: KeptTile?) =
        thread.execute {
            response?.let(::obeyPause)
            if (tile != null) store.keep(request.id, tile)
            if (end(request)) request.answer(tile?.answer(Origin.NETWORK) ?: request.kept?.answer(Origin.STORAGE) ?: TileAnswer.Unavailable)
        }

    /** Whether the request was still in progress. */
    private fun end(request: Request): Boolean {
        if (!inProgress.remove(request)) return false
        request.silence?.cancel(false)
        pump()
        return true
    }

    /** Fails the request when nothing is heard for too long, or when it gets no connection. */
    private fun watch(request: Request) {
        val limit = if (request.isConnected) limits.silenceSeconds else CONNECT_SECONDS
        val left = request.heardAt + TimeUnit.SECONDS.toNanos(limit) - System.nanoTime()
        if (left <= 0) request.call?.cancel()
        else request.silence = thread.schedule({ watch(request) }, left, TimeUnit.NANOSECONDS)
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

        /** NETW-5: how long a tile is fresh when the server says nothing. */
        val DEFAULT_FRESH_MS = TimeUnit.DAYS.toMillis(7)

        /** NETW-9: the pause after a 429 without `Retry-After`. */
        val DEFAULT_PAUSE_NANOS = TimeUnit.SECONDS.toNanos(5)

        /** Far beyond the life of the app, and far from the end of the numbers. */
        val LONGEST_PAUSE_NANOS = TimeUnit.DAYS.toNanos(365)

        const val PART_BYTES = 8192L
    }
}
