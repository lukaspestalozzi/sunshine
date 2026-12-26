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
import okhttp3.Dispatcher
import okhttp3.OkHttpClient
import okhttp3.Response
import okio.Buffer

sealed interface TileAnswer {
    class Tile(val data: ByteArray) : TileAnswer

    /** The server has no such tile: a 404, and nothing else (NETW-6). */
    data object NotPublished : TileAnswer

    data object Unavailable : TileAnswer
}

/**
 * Sends every request to a server and keeps its limits (AD-4, NETW-1 to NETW-9). The website has
 * the same gate in `app/src/platform/gate.ts`, and the iPhone in `Gate.swift`.
 *
 * All its state belongs to one thread of its own, and [get]'s answers come on that thread.
 */
class Gate(private val userAgent: String) {
    class Request internal constructor(internal val url: String, internal val answer: (TileAnswer) -> Unit) {
        internal var call: Call? = null
        internal var silence: ScheduledFuture<*>? = null
        @Volatile internal var heardAt = 0L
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
            .dispatcher(Dispatcher().apply { maxRequestsPerHost = 2 * IN_PROGRESS_LIMIT })
            // Only a backstop: the gate watches the time itself.
            .connectTimeout(30, TimeUnit.SECONDS)
            .readTimeout(30, TimeUnit.SECONDS)
            // All tiles share one connection. When the phone changes its network, the old one is dead, and only a
            // ping without an answer makes the client open a new one.
            .pingInterval(10, TimeUnit.SECONDS)
            // No request goes out that the gate does not count, or to a server that it does not know.
            .retryOnConnectionFailure(false)
            .followRedirects(false)
            // The client repeats a 503 with this header by itself. For the gate, it is the same as none.
            .addNetworkInterceptor { chain ->
                val response = chain.proceed(chain.request())
                if (response.header("Retry-After") != "0") response
                else response.newBuilder().removeHeader("Retry-After").build()
            }
            .build()

    /** Gets a tile as soon as the limits allow it. [answer] is called once, unless the request is dropped. */
    fun get(url: String, answer: (TileAnswer) -> Unit): Request {
        val request = Request(url, answer)
        thread.execute {
            waiting.addLast(request)
            pump()
        }
        return request
    }

    /** Drops a request that is no longer needed. One that still waits is never sent. */
    fun drop(request: Request) {
        thread.execute {
            waiting.remove(request)
            if (end(request)) request.call?.cancel()
        }
    }

    private fun pump() {
        wakeUp?.cancel(false)
        while (waiting.isNotEmpty() && inProgress.size < IN_PROGRESS_LIMIT) {
            val pause = pausedUntil - SystemClock.elapsedRealtimeNanos()
            if (pause > 0) {
                wakeUp = thread.schedule(::pump, pause, TimeUnit.NANOSECONDS)
                return
            }
            send(waiting.removeFirst())
        }
    }

    private fun send(request: Request) {
        val call = client.newCall(okhttp3.Request.Builder().url(request.url).header("User-Agent", userAgent).build())
        request.call = call
        request.heardAt = System.nanoTime()
        inProgress += request
        watch(request)
        call.enqueue(
            object : Callback {
                override fun onFailure(call: Call, e: IOException) = answered(request, null, TileAnswer.Unavailable)

                override fun onResponse(call: Call, response: Response) =
                    answered(request, response, response.use { read(request, it) })
            },
        )
    }

    /** Runs on a thread of the network. */
    private fun read(request: Request, response: Response): TileAnswer {
        request.heardAt = System.nanoTime()
        return when (response.code) {
            200 ->
                try {
                    val tile = Buffer()
                    while (response.body.source().read(tile, PART_BYTES) >= 0) request.heardAt = System.nanoTime()
                    TileAnswer.Tile(tile.readByteArray())
                } catch (_: IOException) {
                    TileAnswer.Unavailable
                }
            404 -> TileAnswer.NotPublished
            else -> TileAnswer.Unavailable
        }
    }

    private fun answered(request: Request, response: Response?, answer: TileAnswer) =
        thread.execute {
            response?.let(::obeyPause)
            if (end(request)) request.answer(answer)
        }

    /** Whether the request was still in progress. */
    private fun end(request: Request): Boolean {
        if (!inProgress.remove(request)) return false
        request.silence?.cancel(false)
        pump()
        return true
    }

    /** Fails the request when nothing is heard for too long. */
    private fun watch(request: Request) {
        val left = request.heardAt + SILENCE_NANOS - System.nanoTime()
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
        /** NETW-4: map tiles in progress. */
        const val IN_PROGRESS_LIMIT = 20

        /** NETW-6: a request fails when no data has arrived for this long. */
        val SILENCE_NANOS = TimeUnit.SECONDS.toNanos(10)

        /** NETW-9: the pause after a 429 without `Retry-After`. */
        val DEFAULT_PAUSE_NANOS = TimeUnit.SECONDS.toNanos(5)

        /** Far beyond the life of the app, and far from the end of the numbers. */
        val LONGEST_PAUSE_NANOS = TimeUnit.DAYS.toNanos(365)

        const val PART_BYTES = 8192L
    }
}
