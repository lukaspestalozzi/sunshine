package com.sunshine.app

import android.net.Uri
import android.os.Handler
import android.os.Looper
import android.webkit.WebView
import androidx.webkit.JavaScriptReplyProxy
import androidx.webkit.WebMessageCompat
import androidx.webkit.WebViewCompat
import java.nio.ByteBuffer
import java.nio.ByteOrder

/** Answers the page when it asks for a path (`app/src/platform/shell.ts`). */
class Asking(private val sunshine: Sunshine) : WebViewCompat.WebMessageListener {
    /** The kinds of answers, in the order of their numbers. */
    private enum class Kind {
        NETWORK,
        STORAGE,
        NOT_PUBLISHED,
        UNAVAILABLE,
    }

    /** What has no answer yet, with the request that it may need. */
    private val open = mutableMapOf<Int, Gate.Request?>()
    private val main = Handler(Looper.getMainLooper())

    override fun onPostMessage(
        view: WebView,
        message: WebMessageCompat,
        sourceOrigin: Uri,
        isMainFrame: Boolean,
        reply: JavaScriptReplyProxy,
    ) {
        val words = message.data.orEmpty().split(' ', limit = 3)
        val id = words[1].toInt()
        when (words[0]) {
            "get" ->
                open[id] =
                    ask(words[2]) { kind, content ->
                        main.post {
                            if (id in open) reply.postMessage(envelope(id, kind, content))
                            open.remove(id)
                        }
                    }
            "drop" -> open.remove(id)?.drop()
            else -> error("Unknown message: ${message.data}")
        }
    }

    /** The page starts anew and knows nothing of what the last one has asked. */
    fun dropAll() {
        open.values.forEach { it?.drop() }
        open.clear()
    }

    /** Finds the answer to a path. Gives back the request if it goes to a server. */
    private fun ask(path: String, answer: (Kind, ByteArray) -> Unit): Gate.Request? {
        val steps = path.substringBefore('?').split('/')
        val question = path.substringAfter('?', "")
        return when (steps[0]) {
            "tiles", "stored" -> {
                val (source, z, x, y) = steps.drop(1)
                val tiles = sunshine.tiles.getValue(TileSource.valueOf(source.uppercase()))
                val id = TileId(z.toInt(), x.toInt(), y.toInt())
                val give = { tile: TileAnswer ->
                    when (tile) {
                        is TileAnswer.Tile -> answer(if (tile.origin == Origin.NETWORK) Kind.NETWORK else Kind.STORAGE, tile.data)
                        TileAnswer.NotPublished -> answer(Kind.NOT_PUBLISHED, NOTHING)
                        TileAnswer.Unavailable -> answer(Kind.UNAVAILABLE, NOTHING)
                    }
                }
                if (steps[0] == "tiles") return tiles.get(id, give)
                tiles.stored(id, give)
                null
            }
            "search" ->
                sunshine.photon.get(question) {
                    if (it == null) answer(Kind.UNAVAILABLE, NOTHING) else answer(Kind.NETWORK, it)
                }
            "shelves" -> {
                val shelf = Shelf.valueOf(steps[1].uppercase())
                if ('?' in path) {
                    sunshine.shelves.get(shelf, question) {
                        if (it == null) answer(Kind.NOT_PUBLISHED, NOTHING) else answer(Kind.STORAGE, it.toByteArray())
                    }
                } else {
                    sunshine.shelves.all(shelf) { answer(Kind.STORAGE, it.joinToString("\n").toByteArray()) }
                }
                null
            }
            else -> error("Unknown path: $path")
        }
    }

    private fun envelope(id: Int, kind: Kind, content: ByteArray): ByteArray =
        ByteBuffer.allocate(8 + content.size).order(ByteOrder.LITTLE_ENDIAN).putInt(id).putInt(kind.ordinal).put(content).array()

    private companion object {
        val NOTHING = ByteArray(0)
    }
}
