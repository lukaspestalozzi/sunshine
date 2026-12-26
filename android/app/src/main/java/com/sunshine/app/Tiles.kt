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

/** Answers the page's messages about tiles (`app/src/platform/shell.ts`). */
class Tiles(private val gate: Gate) : WebViewCompat.WebMessageListener {
    private val requests = mutableMapOf<Int, Gate.Request>()
    private val main = Handler(Looper.getMainLooper())

    override fun onPostMessage(
        view: WebView,
        message: WebMessageCompat,
        sourceOrigin: Uri,
        isMainFrame: Boolean,
        reply: JavaScriptReplyProxy,
    ) {
        val words = message.data.orEmpty().split(' ')
        val id = words[1].toInt()
        when (words[0]) {
            "get" ->
                requests[id] =
                    gate.get(address(words[2])) { answer ->
                        main.post { if (requests.remove(id) != null) reply.postMessage(envelope(id, answer)) }
                    }
            "drop" -> requests.remove(id)?.let(gate::drop)
            else -> error("Unknown message: ${message.data}")
        }
    }

    /** The page starts anew and knows nothing of the requests of the last one. */
    fun dropAll() {
        requests.values.forEach(gate::drop)
        requests.clear()
    }

    private fun address(path: String): String {
        val (source, z, x, y) = path.split('/')
        check(source == "map") { "Unknown source: $source" }
        return "${BuildConfig.MAP_SERVER}/${z.toInt()}/${x.toInt()}/${y.toInt()}.png"
    }

    private fun envelope(id: Int, answer: TileAnswer): ByteArray {
        val (kind, data) =
            when (answer) {
                is TileAnswer.Tile -> 0 to answer.data
                TileAnswer.NotPublished -> 1 to ByteArray(0)
                TileAnswer.Unavailable -> 2 to ByteArray(0)
            }
        return ByteBuffer.allocate(8 + data.size).order(ByteOrder.LITTLE_ENDIAN).putInt(id).putInt(kind).put(data).array()
    }
}
