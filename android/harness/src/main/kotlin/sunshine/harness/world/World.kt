package sunshine.harness.world

import java.io.File
import sunshine.harness.app.HarnessHook
import sunshine.harness.run.Scenario

/**
 * The simulated world of one scenario (STEPS.md section 4, design D5): a new one for every
 * scenario, so that nothing carries over (4). It holds S and the device's zone ([clock]), the
 * three servers with their rules and the request log, the terrain, what a scenario puts into the
 * storage before a launch, the horizons, the scenario's seed, the network's state, what the app
 * reported through the hook, and the findings of the checks of every scenario (4.7).
 *
 * The app reaches it only through the harness's platform (`HarnessPlatform` with `SimulatedHttp`,
 * S and `HarnessHook`); the step definitions read and change it directly.
 */
class World(
    /** The scenario that this world belongs to. */
    val scenario: Scenario,
    /** The repository's root, for the pinned test data (the system property `sunshine.root`), if known. */
    root: File? = null
) {
    val clock = WorldClock()
    val log = RequestLog()
    val servers = Servers(this)
    val rules = Rules(this)
    val cache = HttpCacheModel()

    /** The terrain that the elevation server serves (4.3): the default plain until a step sets another. */
    @Volatile var terrain: Terrain = Terrain()

    val pinned = Pinned(root)
    val horizons = Horizons()
    val storage = WorldStorage()
    val seed = Seed(scenario.id)

    /** What the app reported through its test hook (4.6). */
    val hook = HarnessHook(this)

    /**
     * The self-test's stub's state (its elements and watches) as its last process left it, which
     * belongs to the self-test and outlives the app's process (`StubWorld.keep`, change
     * emulator-driver D9); null before the stub kept any.
     */
    @Volatile var stubKept: String? = null

    /** The device's network as the servers see it (steps 5 to 7); the platform's view is the device's `Radio`. */
    @Volatile var network: Network = Network.ONLINE

    enum class Network {
        /** Online (4.1): requests reach the servers. */
        ONLINE,

        /** No connection: every request fails at once and reaches no server. */
        OFFLINE,

        /** A connection without internet: every request fails at once with a network error. */
        NO_INTERNET
    }

    private val faults = ArrayList<String>()

    /** Records a finding of the checks of every scenario (4.7); the step during which it was found fails. */
    fun fault(finding: String) {
        synchronized(faults) { faults.add(finding) }
    }

    /** The findings not yet reported, which this call takes. */
    fun takeFaults(): List<String> = synchronized(faults) { faults.toList().also { faults.clear() } }
}
