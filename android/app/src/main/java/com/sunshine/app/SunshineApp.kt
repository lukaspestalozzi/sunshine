package com.sunshine.app

import android.app.Application
import android.content.Context

/** What lives as long as the app's process. */
class SunshineApp : Application() {
    val internet by lazy { Internet(this) }

    /** The one gate to each server (AD-4). */
    val gates by lazy {
        val addresses = mapOf(Server.MAP to BuildConfig.MAP_SERVER, Server.ELEVATION to BuildConfig.ELEVATION_SERVER)
        Server.entries.associateWith { server ->
            // A folder that Android leaves out of backups and transfers (PRIVACY-3) and never clears by itself (KEEP-1).
            val store = TileStore(noBackupFilesDir.resolve("tiles/${server.name.lowercase()}.db"), BROWSED_TILES_BYTES)
            Gate(USER_AGENT, server, addresses.getValue(server), store) { internet.isThere }
        }
    }

    private companion object {
        /** How the app introduces itself (NETW-2). */
        const val USER_AGENT = "Sunshine/${BuildConfig.VERSION_NAME} (Android; ${BuildConfig.APPLICATION_ID})"

        /** The default of `Browsed tiles limit` for each server (CFG-1). */
        const val BROWSED_TILES_BYTES = 512L shl 20
    }
}

val Context.sunshine
    get() = applicationContext as SunshineApp
