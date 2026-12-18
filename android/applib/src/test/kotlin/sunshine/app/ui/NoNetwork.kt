package sunshine.app.ui

import sunshine.app.platform.Cancellable
import sunshine.app.platform.HttpEngine
import sunshine.app.platform.HttpEvents
import sunshine.app.platform.HttpRequest
import sunshine.app.platform.Platform

/**
 * A network that no request leaves (QA-6: no test calls a live server): it keeps each request
 * and never answers. The shell's tests launch the app with the device's own platform, and once
 * the map shows, it asks for its tiles; through this engine they stay loading, Fog.
 */
class NoNetwork : HttpEngine {
    /** The address of every request sent, in order. */
    val sent = ArrayList<String>()

    override fun start(request: HttpRequest, events: HttpEvents): Cancellable {
        sent += request.url
        return Cancellable {}
    }
}

/** [real] with [NoNetwork] in place of its network. */
class WithoutNetwork(real: Platform, override val http: NoNetwork = NoNetwork()) : Platform by real
