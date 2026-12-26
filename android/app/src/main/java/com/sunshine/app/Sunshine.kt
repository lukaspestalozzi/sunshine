package com.sunshine.app

import android.content.Context

/**
 * What lives as long as the app's process.
 *
 * It isn't an `Application` of our own, because Android puts its plain one in the place while it backs the app up.
 */
class Sunshine private constructor(context: Context) {
    val internet = Internet(context)

    /** The one gate to each server (AD-4). */
    val gates =
        mapOf(Server.MAP to BuildConfig.MAP_SERVER, Server.ELEVATION to BuildConfig.ELEVATION_SERVER).mapValues { (server, address) ->
            // A folder that Android leaves out of backups and transfers (PRIVACY-3) and never clears by itself (KEEP-1).
            val store = TileStore(context.noBackupFilesDir.resolve("tiles/${server.name.lowercase()}.db"), BROWSED_TILES_BYTES)
            Gate(USER_AGENT, server, address, store) { internet.isThere }
        }

    companion object {
        /** How the app introduces itself (NETW-2). */
        private const val USER_AGENT = "Sunshine/${BuildConfig.VERSION_NAME} (Android; ${BuildConfig.APPLICATION_ID})"

        /** The default of `Browsed tiles limit` for each server (CFG-1). */
        private const val BROWSED_TILES_BYTES = 512L shl 20

        private var instance: Sunshine? = null

        /** Only for the main thread. */
        fun of(context: Context) = instance ?: Sunshine(context.applicationContext).also { instance = it }
    }
}
