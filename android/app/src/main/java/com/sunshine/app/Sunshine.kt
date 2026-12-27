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

    /** The phone's backup includes this file, and nothing else (`res/xml/backup.xml`). */
    val settings: SharedPreferences = context.getSharedPreferences("settings", Context.MODE_PRIVATE)

    /** The one gate to each server (AD-4). */
    val gates =
        mapOf(Server.MAP to BuildConfig.MAP_SERVER, Server.ELEVATION to BuildConfig.ELEVATION_SERVER).mapValues { (server, address) ->
            // A folder that Android leaves out of backups and transfers (PRIVACY-3) and never clears by itself (KEEP-1).
            val store = TileStore(context.noBackupFilesDir.resolve("tiles/${server.name.lowercase()}.db"), bytes(settings.getInt(TILES_LIMIT, DEFAULT_TILES_LIMIT)))
            Gate(USER_AGENT, server, address, store) { internet.isThere }
        }

    /** Keeps at most so many MiB for each server, also at the next start, before the page can say it again (CFG-1). */
    fun limitKeptTiles(mebibytes: Int) {
        settings.edit { putInt(TILES_LIMIT, mebibytes) }
        gates.values.forEach { it.limitKept(bytes(mebibytes)) }
    }

    /** Removes all kept tiles. [answer] is called on another thread with whether that worked for all servers. */
    fun clearKeptTiles(answer: (Boolean) -> Unit) {
        val answers = gates.values.map { gate -> CompletableFuture<Boolean>().also { gate.clearKept(it::complete) } }
        CompletableFuture.allOf(*answers.toTypedArray()).thenRun { answer(answers.all { it.join() }) }
    }

    companion object {
        /** How the app introduces itself (NETW-2). */
        private const val USER_AGENT = "Sunshine/${BuildConfig.VERSION_NAME} (Android; ${BuildConfig.APPLICATION_ID})"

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
