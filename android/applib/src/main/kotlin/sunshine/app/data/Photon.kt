package sunshine.app.data

import org.json.JSONArray
import org.json.JSONException
import org.json.JSONObject
import org.json.JSONTokener
import sunshine.app.platform.Cancellable
import sunshine.app.platform.Platform
import sunshine.core.LatLon
import sunshine.core.photonUrl

/** What a search request gave (NETW-6, NETW-7). */
sealed interface PhotonResult {
    /** Photon's answer: its GeoJSON features, each as nested maps and lists, and the answer's text to save (FIND-5). */
    class Found(val features: List<Map<String, Any?>>, val body: String) : PhotonResult

    /** Any error (NETW-6: for Photon every error is a failure): an error status, a timeout, offline, an answer that is no GeoJSON. */
    class Failed(val reason: String) : PhotonResult
}

/**
 * Photon's search (NETW-7, design D4.7) for the `Search` page (package 24): one request through the
 * [Scheduler] (one at a time, 10 s to complete: NETW-4, NETW-6), the answer parsed with `org.json`
 * on `Tasks.io`. A request is never repeated (NETW-8). Main thread.
 */
class Photon(
    private val platform: Platform,
    private val scheduler: Scheduler,
    /** The request of NETW-7 for a text and a bias; the core's [photonUrl] where null. */
    private val address: ((String, LatLon) -> String)? = null
) : AppService {
    private var closed = false

    /**
     * Searches for [query], the text as NETW-7 sends it, at [bias], the rounded map centre; [onDone]
     * runs once on the main thread, unless the search is cancelled first.
     */
    fun search(query: String, bias: LatLon, onDone: (PhotonResult) -> Unit): Cancellable {
        var cancelled = false
        if (closed) return Cancellable { }
        val request = scheduler.request(
            Server.SEARCH,
            Kind.SEARCH,
            address?.invoke(query, bias) ?: photonUrl(query, bias),
            emptyMap()
        ) { outcome ->
            if (cancelled || closed) return@request
            platform.tasks.io("search answer", { parse(outcome) }) { result ->
                if (!cancelled && !closed) onDone(result.getOrThrow())
            }
        }
        return Cancellable {
            cancelled = true
            request.cancel()
        }
    }

    override fun close() {
        closed = true
    }

    companion object {
        private const val OK = 200

        /** Photon's answer, or the failure it is (NETW-6). */
        fun parse(outcome: Outcome): PhotonResult {
            if (outcome is Outcome.Failure) return PhotonResult.Failed(outcome.reason)
            val answer = outcome as Outcome.Answer
            if (answer.status != OK) return PhotonResult.Failed("HTTP ${answer.status}")
            val body = answer.body.toString(Charsets.UTF_8)
            return try {
                val root = JSONTokener(body).nextValue() as? JSONObject ?: return PhotonResult.Failed("the answer is no JSON object")
                val features = root.optJSONArray("features") ?: return PhotonResult.Failed("the answer has no features")
                val list = ArrayList<Map<String, Any?>>(features.length())
                for (i in 0 until features.length()) {
                    val feature = features.opt(i) as? JSONObject ?: return PhotonResult.Failed("feature $i is no object")
                    list.add(map(feature))
                }
                PhotonResult.Found(list, body)
            } catch (e: JSONException) {
                PhotonResult.Failed("the answer is no JSON: ${e.message}")
            }
        }

        private fun map(o: JSONObject): Map<String, Any?> {
            val map = LinkedHashMap<String, Any?>()
            for (name in o.keys()) map[name] = value(o.opt(name))
            return map
        }

        private fun value(v: Any?): Any? = when (v) {
            null, JSONObject.NULL -> null
            is JSONObject -> map(v)
            is JSONArray -> List(v.length()) { value(v.opt(it)) }
            else -> v
        }
    }
}
