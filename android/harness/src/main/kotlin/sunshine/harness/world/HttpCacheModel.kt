package sunshine.harness.world

/**
 * A model of a browser's HTTP cache (STEPS.md 4.6 item 14), which the web's definitions need. The
 * Android app keeps its tiles itself (NETW-5, KEEP-1), so no request of it is answered from a
 * cache below it and nothing uses this model; package 05 says whether a rule needs it and fills it
 * then. Empty on purpose.
 */
class HttpCacheModel {
    /** The cached answer for [request], or null: the Android app has no cache below its requests. */
    fun answer(request: LoggedRequest): Outcome.Answer? = null
}
