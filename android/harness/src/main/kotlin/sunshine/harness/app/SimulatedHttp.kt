package sunshine.harness.app

import sunshine.app.platform.Cancellable
import sunshine.app.platform.HttpEngine
import sunshine.app.platform.HttpEvents
import sunshine.app.platform.HttpRequest
import sunshine.harness.world.World

/**
 * The app's HTTP in a scenario run (design D5.2, D5.4): every request goes to the world's three
 * simulated servers, which log it and answer on S. OkHttp is not in the path; the app's own
 * scheduler, limits, timeouts and retries are (STEPS.md 4.2).
 */
class SimulatedHttp(private val world: World) : HttpEngine {
    override fun start(request: HttpRequest, events: HttpEvents): Cancellable = world.servers.start(request, events)
}
