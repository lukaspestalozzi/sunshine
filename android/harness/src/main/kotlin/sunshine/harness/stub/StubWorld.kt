package sunshine.harness.stub

import sunshine.harness.world.Outcome
import sunshine.harness.world.Plan
import sunshine.harness.world.World

/**
 * The stub's actions on the world (change emulator-driver, R11): a server's plan and a release,
 * and the stub's own state, which outlives the app's process (D9).
 * In the harness's own process they act on the [World] ([Local]); in the agent build they are
 * calls of the seam to the driver's world, which acts the same way ([sunshine.harness.remote.AgentSeam.stubWorld]).
 */
interface StubWorld {
    /** Answers each request to [server] as [outcome] says ("held", "not-accepted", "error", else its default answer after [delayMs]). */
    fun plan(server: String, outcome: String, delayMs: Long)

    /** Releases the held request [id]. */
    fun release(id: String)

    /**
     * Keeps the stub's [state] (its elements and watches, as JSON) in the world, where it outlives
     * the app's process: a real end of the process (the driver's, change emulator-driver D9) starts
     * a new stub, which takes it up again ([kept]).
     */
    fun keep(state: String)

    /** The stub's state that an earlier process of this scenario kept, or null. */
    fun kept(): String?

    /** The stub's actions on [world] itself. */
    class Local(private val world: World) : StubWorld {
        override fun plan(server: String, outcome: String, delayMs: Long) {
            // A plan per server: an earlier plan for another server stays.
            val previous = world.servers.override
            world.servers.override = { request, released ->
                if (request.server != server) {
                    previous?.invoke(request, released)
                } else {
                    when (if (released) "answer" else outcome) {
                        "held" -> Plan(Outcome.Held)
                        "not-accepted" -> Plan(Outcome.NotAccepted)
                        "error" -> Plan(Outcome.NetworkError())
                        else -> Plan(world.servers.defaultAnswer(request), delayMs)
                    }
                }
            }
        }

        override fun release(id: String) {
            world.servers.release(id)
        }

        override fun keep(state: String) {
            world.stubKept = state
        }

        override fun kept(): String? = world.stubKept
    }
}
