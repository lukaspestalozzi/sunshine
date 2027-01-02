package com.sunshine.app

import android.content.Context
import android.content.SharedPreferences
import androidx.core.content.edit
import java.util.concurrent.CompletableFuture

/**
 * What lives as long as the app's process.
 *
 * It isn't an `Application` of our own, because Android puts its plain one in the place while it backs the app up.
 */
class Sunshine private constructor(context: Context) {
    val internet = Internet(context)
    private val storage = Storage(context)

    /** The phone's backup includes this file, and nothing else (`res/xml/backup.xml`). */
    val settings: SharedPreferences = context.getSharedPreferences("settings", Context.MODE_PRIVATE)

    /**
     * What else the app finds again at its next start. The last view can be the user's position: no backup includes it
     * (PRIVACY-3). Up to 0.12.0 it lay among the settings.
     */
    val state: SharedPreferences =
        context.getSharedPreferences("state", Context.MODE_PRIVATE).also { state ->
            settings.getString("state", null)?.let {
                state.edit { putString("state", it) }
                settings.edit { remove("state") }
            }
        }

    /** The folder that Android leaves out of backups and transfers (PRIVACY-3) and never clears by itself (KEEP-1). */
    private val folder = context.noBackupFilesDir

    /** One for each server, whose limits hold for all its tiles together (NETW-4). */
    private val gates = Server.entries.associateWith { Gate(USER_AGENT, it.limits) }

    /** The one gate whose rate can slow the map down (STATE-2). */
    val swisstopo = gates.getValue(Server.SWISSTOPO)

    /** The one way to the tiles of each kind (AD-4). */
    val tiles =
        mapOf(
            TileSource.MAP to BuildConfig.MAP_SERVER,
            TileSource.ELEVATION to BuildConfig.ELEVATION_SERVER,
            TileSource.WINTER to BuildConfig.WINTER_SERVER,
            TileSource.ROUTES to BuildConfig.ROUTES_SERVER,
        ).mapValues { (source, address) ->
            val limit = bytes(settings.getInt(TILES_LIMIT, DEFAULT_TILES_LIMIT))
            KeptTiles(gates.getValue(source.server), source, address, { internet.isThere }) { opened ->
                TileStore(folder.resolve("tiles/${source.name.lowercase()}.db"), limit, opened)
            }
        }

    val regions =
        Regions(
            folder.resolve("regions/regions.json"),
            tiles.mapValues { it.value.loader },
            { internet.isThere },
        ) { storage.isLow }
            .also {
                internet.listeners += it::look
                storage.listeners += it::look
            }

    val background = Background(context, regions)

    /** The one way to Photon. */
    val photon = Photon(Gate(USER_AGENT, Photon.LIMITS), BuildConfig.SEARCH_SERVER)

    /** Beyond the screen, which opens anew each time. */
    val pageEnds = PageEnds()

    val shelves = Shelves(folder.resolve("searches/searches.db"))

    /** Keeps at most so many MiB for each kind of tile, also at the next start, before the page can say it again (CFG-1). */
    fun limitKeptTiles(mebibytes: Int) {
        settings.edit { putInt(TILES_LIMIT, mebibytes) }
        tiles.values.forEach { it.limit(bytes(mebibytes)) }
    }

    /** Removes all kept tiles that belong to no region. [answer] is called on another thread with whether that worked for all kinds. */
    fun clearKeptTiles(answer: (Boolean) -> Unit) {
        val answers = tiles.values.map { one -> CompletableFuture<Boolean>().also { one.clear(it::complete) } }
        CompletableFuture.allOf(*answers.toTypedArray()).thenRun { answer(answers.all { it.join() }) }
    }

    companion object {
        /** How the app introduces itself, with the address where a map server reaches us (NETW-2). */
        private const val USER_AGENT = "Sunshine/${BuildConfig.VERSION_NAME} (Android; ${BuildConfig.APPLICATION_ID}; sunshine@pestalozzi.dev)"

        /** The name of the limit among the settings. */
        private const val TILES_LIMIT = "tilesLimit"

        /** The default of `Browsed tiles limit` in MiB (CFG-1). */
        private const val DEFAULT_TILES_LIMIT = 512

        private fun bytes(mebibytes: Int) = mebibytes.toLong() shl 20

        private var instance: Sunshine? = null

        /** Only for the main thread. */
        fun of(context: Context) = instance ?: Sunshine(context.applicationContext).also { instance = it }
    }
}
