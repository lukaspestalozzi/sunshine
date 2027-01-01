package com.sunshine.app

import java.net.HttpURLConnection
import java.net.URL
import org.json.JSONArray
import org.json.JSONObject

/** The tests' own tile server, `app/tests/tile-server.ts`, on the computer that runs the simulated phone (`phone.sh`). */
object TileServer {
    /** Times in ms; no [end] while the request is in progress. */
    class Entry(
        val path: String,
        val userAgent: String,
        val ifNoneMatch: String,
        val ifModifiedSince: String,
        val start: Long,
        val end: Long?,
        val status: Int?,
    ) {
        val zoom
            get() = path.split('/')[1].toInt()

        val column
            get() = path.split('/')[2].toInt()

        /** Their pictures are of the same type as those of OpenTopoMap. */
        val isOfSkiRoutes
            get() = path.startsWith("/routes/")
    }

    /** Where the tiles of each kind are. */
    val ADDRESSES =
        mapOf(
            TileSource.MAP to BuildConfig.MAP_SERVER,
            TileSource.ELEVATION to BuildConfig.ELEVATION_SERVER,
            TileSource.WINTER to BuildConfig.WINTER_SERVER,
            TileSource.ROUTES to BuildConfig.ROUTES_SERVER,
        )

    /** The requests for tiles of OpenTopoMap. */
    fun log() = everything().filter { it.path.endsWith(".png") && !it.isOfSkiRoutes }

    /** The requests for elevation tiles. */
    fun elevationLog() = everything().filter { it.path.endsWith(".webp") }

    /** The requests for tiles of the Swiss winter map. */
    fun winterLog() = everything().filter { it.path.endsWith(".jpeg") }

    /** The requests to swisstopo. */
    fun swisstopoLog() = everything().filter { it.path.endsWith(".jpeg") || it.isOfSkiRoutes }

    /** The questions to Photon. */
    fun searchLog() = everything().filter { it.path.startsWith("/api/") }.map { it.path.substringAfter('?') }

    fun everything(): List<Entry> {
        val log = JSONArray(send("GET", "log"))
        return List(log.length()) { i ->
            val one = log.getJSONObject(i)
            Entry(
                one.getString("path"),
                one.optString("userAgent"),
                one.optString("ifNoneMatch"),
                one.optString("ifModifiedSince"),
                one.getLong("start"),
                if (one.has("end")) one.getLong("end") else null,
                if (one.has("status")) one.getInt("status") else null,
            )
        }
    }

    /** Empties the log and drops the rule. */
    fun reset() {
        send("DELETE", "log")
    }

    /**
     * How many ms a request of a download came too early for the pace of NETW-4, one in 200 ms. The clock is this
     * server's, and a slow phone can hold any request back on its way, so up to [HELD_BACK_MS] are no fault. [GateTest]
     * looks at the phone's own clock.
     */
    fun aheadOfPace(log: List<Entry>): Long =
        log.indices.maxOf { last -> (0..last).maxOf { first -> 200 * (last - first) - (log[last].start - log[first].start) } }

    const val HELD_BACK_MS = 500L

    /**
     * The most requests that were in progress at the same time. When the app drops one, it sends the next at once, and the
     * tunnel between the phone and this server (`adb reverse` in `phone.sh`) may tell of the new one first: in 60 rounds of
     * quick panning on GitHub once, 1 ms before the other (January 2027). So the last [HEARD_LATE_MS] of a dropped request
     * don't count.
     */
    fun mostAtOnce(log: List<Entry>): Int =
        log.maxOf { one ->
            log.count {
                val end = it.end ?: Long.MAX_VALUE
                it.start <= one.start && (if (it.status == null) end - HEARD_LATE_MS else end) > one.start
            }
        }

    private const val HEARD_LATE_MS = 50L

    fun rule(vararg rule: Pair<String, Any>) {
        send("PUT", "rule", JSONObject(rule.toMap()).toString())
    }

    /** The colour of a tile, as `app/tests/tile-picture.ts` paints it. */
    fun colour(z: Int, x: Int, y: Int): List<Int> =
        listOf(40 + (x * 37 + z * 11) % 180, 40 + (y * 53 + z * 7) % 180, 40 + (x * 17 + y * 29) % 180)

    /** The colour of a ski route (`app/tests/route-tile.ts`). */
    val ROUTE = listOf(0, 90, 200)

    private fun send(method: String, path: String, body: String? = null): String {
        val connection = URL("${BuildConfig.MAP_SERVER}/$path").openConnection() as HttpURLConnection
        connection.requestMethod = method
        if (body != null) {
            connection.doOutput = true
            connection.outputStream.use { it.write(body.toByteArray()) }
        }
        return connection.inputStream.use { it.readBytes().decodeToString() }
    }
}
