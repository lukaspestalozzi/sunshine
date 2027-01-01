package com.sunshine.app

import android.util.AtomicFile
import java.io.File
import java.io.IOException
import java.util.concurrent.CopyOnWriteArraySet
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit
import org.json.JSONArray
import org.json.JSONException
import org.json.JSONObject

/**
 * The offline regions, in the order in which they were added (section 3.8 of the spec). The iPhone has the same in
 * `Regions.swift`.
 *
 * Their list lies in a file of its own. Each server's [Loader] loads its part of the current region. Whether a region is
 * complete follows from the tiles that they find stored.
 *
 * All its state belongs to one thread of its own.
 *
 * @param loaders those of the servers whose tiles a region holds (REG-4)
 * @param winter the one of the Swiss winter map. It has nothing to load, and no region waits for it. It only says what its
 *   tiles take.
 */
class Regions(
    file: File,
    private val loaders: Map<Server, Loader>,
    winter: Loader,
    private val isOnline: () -> Boolean,
    private val isStorageLow: () -> Boolean,
) {
    /**
     * @property text what the page keeps with it
     * @property isDeleted whether only its tiles are still to be released
     * @property completedAt in ms since 1970, in UTC
     */
    private class Region(val id: Long, var text: String, val parts: Map<Server, List<TileRange>>) {
        var isDeleted = false
        var completedAt: Long? = null
        var bytes = 0L

        fun part(server: Server) = RegionTiles(id, parts.getValue(server))

        val count = parts.keys.sumOf { part(it).count }
    }

    /** For the page (`KeptContent` in `app/src/platform/port.ts`). */
    @Volatile
    var content = ""
        private set

    /** Whether a region isn't complete yet. */
    @Volatile
    var isUnfinished = false
        private set

    /** Whether the download can't go on because the server fails. */
    @Volatile
    var waitsForServer = false
        private set

    /** How far the region is that isn't complete yet, for the phone's notification. Nothing until that is known. */
    @Volatile
    var percent: Int? = null
        private set

    /** Called when something of the above has changed, on a thread of its own. */
    val listeners = CopyOnWriteArraySet<() -> Unit>()

    private val thread = Executors.newSingleThreadScheduledExecutor()
    private val file = AtomicFile(file)
    private val regions = read().toMutableList()
    private val loaded = mutableMapOf<Server, Loaded>()
    private var winterBytes = 0L
    /** What the loaders do now, and what the list says besides the progress. */
    private var plan: List<Any?> = emptyList()
    private var states: List<Any?> = emptyList()
    private var isTelling = false

    init {
        isUnfinished = current() != null
        content = describe()
        for ((server, loader) in loaders) {
            loader.changed = {
                thread.execute {
                    loaded[server] = it
                    look()
                }
            }
        }
        winter.changed = {
            thread.execute {
                winterBytes = it.bytes
                look()
            }
        }
        // With this it opens its store and says what is in it.
        winter.follow(Plan(emptyList(), emptyList(), current = null, mayLoad = false))
        look()
    }

    fun add(id: Long, text: String, parts: Map<Server, List<TileRange>>) = change { regions += Region(id, text, parts) }

    fun change(id: Long, text: String) = change { find(id)?.text = text }

    fun delete(id: Long) = change { find(id)?.isDeleted = true }

    /** The network or the storage is another one. */
    fun look() = thread.execute(::lookAgain)

    /** The phone gives the app time again. */
    fun wake() = loaders.values.forEach(Loader::wake)

    private fun find(id: Long) = regions.find { it.id == id }

    /** The region whose turn it is (REG-5). */
    private fun current() = regions.find { !it.isDeleted && it.completedAt == null }

    private fun change(change: () -> Unit) =
        thread.execute {
            change()
            write()
            lookAgain()
        }

    /** Compares what the loaders say with the list, gives them their next work and tells the page. */
    private fun lookAgain() {
        val isKnown = loaded.size == loaders.size
        if (isKnown) {
            var isOther = regions.removeAll { region -> region.isDeleted && loaded.values.all { region.id in it.released } }
            for (region in regions) isOther = check(region) || isOther
            if (isOther) write()
        }
        val current = current()
        val mayLoad = isOnline() && !isStorageLow()
        val next = listOf(regions.map { it.id to it.isDeleted }, current?.id, mayLoad)
        if (next != plan) {
            plan = next
            for ((server, loader) in loaders) {
                val (deleted, needed) = regions.partition { it.isDeleted }
                loader.follow(Plan(needed.map { it.part(server) }, deleted.map { it.part(server) }, current?.id, mayLoad))
            }
        }
        tell()
    }

    /** Whether a region has become complete, or isn't any more, because the phone has lost its tiles. */
    private fun check(region: Region): Boolean {
        val isStored = loaded.all { (server, it) -> (it.counts[region.id] ?: return false) >= region.part(server).count }
        val sizes = loaded.values.map { it.sizes[region.id] }
        if (region.completedAt != null && !isStored) {
            region.completedAt = null
        } else if (region.completedAt == null && null !in sizes) {
            region.completedAt = System.currentTimeMillis()
            region.bytes = sizes.sumOf { it!! }
        } else {
            return false
        }
        return true
    }

    /** REG-6 */
    private fun stateOf(region: Region, current: Region?): String {
        val open = loaded.values.filter { region.id !in it.sizes }
        return when {
            region.completedAt != null -> "complete"
            region != current -> "waiting"
            !isOnline() -> "no network"
            isStorageLow() || open.any { it.trouble == Trouble.STORAGE } -> "no storage"
            open.isNotEmpty() && open.all { it.trouble == Trouble.SERVER } -> "no server"
            else -> "downloading"
        }
    }

    private fun doneOf(region: Region) = loaded.values.sumOf { it.counts[region.id] ?: 0 }

    /** Tells of another list or state at once, and of the progress twice a second. */
    private fun tell() {
        val shown = regions.filter { !it.isDeleted }
        val current = current()
        val now = shown.map { listOf(it.id, it.text, stateOf(it, current)) }
        if (now != states) {
            states = now
            publish()
        } else if (!isTelling) {
            isTelling = true
            thread.schedule(
                {
                    isTelling = false
                    publish()
                },
                TELL_MS,
                TimeUnit.MILLISECONDS,
            )
        }
    }

    private fun publish() {
        val current = current()
        isUnfinished = current != null
        waitsForServer = current != null && stateOf(current, current) == "no server"
        percent = current?.takeIf { loaded.size == loaders.size }?.let { minOf(99, (100L * doneOf(it) / it.count).toInt()) }
        val next = describe()
        if (next == content) return
        content = next
        listeners.forEach { it() }
    }

    private fun describe(): String {
        val current = current()
        val list =
            regions.filter { !it.isDeleted }.map {
                JSONObject()
                    .put("id", it.id)
                    .put("text", it.text)
                    .put("state", stateOf(it, current))
                    .put("done", doneOf(it))
                    .put("all", it.count)
                    // Without a value there is no such entry.
                    .put("completedAt", it.completedAt)
                    .put("bytes", it.completedAt?.let { _ -> it.bytes })
            }
        val bytes = JSONObject()
        for (server in loaders.keys) bytes.put(server.name.lowercase(), loaded[server]?.bytes ?: 0)
        bytes.put("winter", winterBytes)
        return JSONObject().put("regions", JSONArray(list)).put("bytes", bytes).toString()
    }

    private fun read(): List<Region> =
        try {
            val list = JSONArray(file.readFully().decodeToString())
            List(list.length()) { i ->
                val one = list.getJSONObject(i)
                Region(one.getLong("id"), one.getString("text"), partsOf(one.getJSONArray("ranges"))).apply {
                    isDeleted = one.getBoolean("isDeleted")
                    completedAt = if (one.has("completedAt")) one.getLong("completedAt") else null
                    bytes = one.getLong("bytes")
                }
            }
        } catch (_: IOException) {
            // There is none yet.
            emptyList()
        } catch (_: JSONException) {
            emptyList()
        }

    private fun write() {
        val list =
            regions.map {
                JSONObject()
                    .put("id", it.id)
                    .put("text", it.text)
                    .put("ranges", rangesOf(it.parts))
                    .put("isDeleted", it.isDeleted)
                    .put("completedAt", it.completedAt)
                    .put("bytes", it.bytes)
            }
        try {
            val stream = file.startWrite()
            try {
                stream.write(JSONArray(list).toString().toByteArray())
                file.finishWrite(stream)
            } catch (_: IOException) {
                file.failWrite(stream)
            }
        } catch (_: IOException) {
            // On a full phone, the list is the old one again at the next start.
        }
    }

    companion object {
        private const val TELL_MS = 500L

        /** The ranges of a region as the page gives them (`app/src/platform/shell.ts`). */
        fun partsOf(ranges: JSONArray): Map<Server, List<TileRange>> {
            val all = List(ranges.length()) { ranges.getJSONObject(it) }
            return Server.entries.associateWith { server ->
                all.filter { it.getString("source") == server.name.lowercase() }
                    .map { TileRange(it.getInt("z"), it.getInt("west"), it.getInt("north"), it.getInt("east"), it.getInt("south")) }
            }
        }

        private fun rangesOf(parts: Map<Server, List<TileRange>>) =
            JSONArray(
                parts.flatMap { (server, ranges) ->
                    ranges.map {
                        JSONObject()
                            .put("source", server.name.lowercase())
                            .put("z", it.z)
                            .put("west", it.west)
                            .put("north", it.north)
                            .put("east", it.east)
                            .put("south", it.south)
                    }
                },
            )
    }
}
