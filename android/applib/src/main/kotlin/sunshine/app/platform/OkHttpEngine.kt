package sunshine.app.platform

/**
 * The real HTTP engine over OkHttp (design D5.5): no cache, no retries, no redirects to other
 * hosts, call and read timeouts of 60 s as backstops behind the app's own timers (NETW-6), events
 * from an `EventListener`, posted to the main thread through [tasks].
 *
 * Package 17 fills the body. Until then every request fails at once.
 */
class OkHttpEngine(private val tasks: Tasks) : HttpEngine {
    override fun start(request: HttpRequest, events: HttpEvents): Cancellable {
        var cancelled = false
        tasks.post("http: not yet built") { if (!cancelled) events.failed("the HTTP engine comes with package 17") }
        return Cancellable { cancelled = true }
    }
}
