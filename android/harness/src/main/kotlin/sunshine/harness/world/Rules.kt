package sunshine.harness.world

/**
 * The answer rules of STEPS.md 6.2 (steps 8 to 19), which package 05 writes: for each aspect of an
 * answer (outcome, delay, headers, size) the latest rule that matches the request decides, and a
 * `the next …` rule lapses once used (STEPS.md 6.2). Until then no step gives a rule, and every
 * request is answered by the defaults of 4.1 ([Servers.defaultAnswer]).
 *
 * The servers call [plan] once when a request is sent, on the thread that sent it, and once more
 * for a held request when step 13 releases it ([released] true; the plan must then not hold it
 * again).
 */
class Rules(private val world: World) {
    /** What the server does with [request]. */
    fun plan(request: LoggedRequest, released: Boolean): Plan = Plan(world.servers.defaultAnswer(request))
}
