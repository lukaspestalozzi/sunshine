package sunshine.harness.run

import sunshine.harness.world.SyntheticTerrain
import sunshine.harness.world.Terrain
import sunshine.harness.world.World

/**
 * The checkpoint of a restart of the device (change emulator-driver, stage 5, L12): what the
 * driver's next phase needs to go on with the scenario after the boot, as JSON, and how it takes
 * it up.
 *
 * It carries S and the world's clock, the request log, the network as the servers see it, the
 * servers' rules of a status, a hold or step 14 for tiles, what the scenario stored, a stated plain
 * (step 20), the self-test's stub as the world keeps it, the device part's own
 * ([sunshine.harness.device.Device.carry]), the steps that ran and the run's phases.
 * What the app reported through the hook belongs to the process that reported it: a new process
 * reports anew. No saved state of the app's activity is carried: after a restart the platform holds
 * none (STEPS.md step 60). Every other part of the world that holds something at that moment (any
 * other rule of the servers, a held request, a stated terrain other than a plain, a stated horizon, a
 * storage condition) is not carried, nor is what a step set on the device ([ON_THE_DEVICE]), which
 * the end of the phase sets back: the step fails and names it.
 */
object Carry {
    const val FORMAT = 3L

    /**
     * The steps whose state the device part sets back at a phase's end and the next phase does not
     * set again: the location switch, the positions and the heading, the window with its density,
     * text size, settings and language, and the refusal of foreground jobs.
     */
    val ON_THE_DEVICE = setOf(25, 27, 28, 44, 45, 46, 48, 49, 203, 210, 213, 252, 253)

    /** The checkpoint of [run] after its step [step] restarted the device; the next phase goes on with the step after it. */
    fun checkpoint(run: ScenarioRun, step: CompiledStep, elapsedMs: Long): Map<String, Any?> {
        val world = run.world
        val parts = linkedMapOf<String, Any?>()
        fun part(name: String, block: () -> Any?) {
            parts[name] =
                try {
                    block()
                } catch (e: StepFailed) {
                    throw e
                } catch (e: Exception) {
                    throw StepFailed("$name holds ${e.message ?: e.toString()}, which ${cannot()}")
                }
        }
        if (world.servers.override != null) throw StepFailed("the self-test's servers ${cannot()}")
        if (world.servers.heldRequests().isNotEmpty()) throw StepFailed("a held request ${cannot()}")
        if (!world.horizons.isEmpty()) throw StepFailed("a stated horizon or sun ${cannot()}")
        run.ranSteps.filter { it in ON_THE_DEVICE }.sorted().let { steps ->
            if (steps.isNotEmpty()) throw StepFailed("what step ${steps.joinToString(" and step ")} set on the device ${cannot()}")
        }
        part("the servers") { world.rules.carry() }
        part("the terrain") { terrain(world.terrain) }
        part("the clock") { world.clock.carry() }
        part("the request log") { world.log.carry(world.clock.s.nowMs()) }
        part("the storage") { world.storage.carry() }
        part("the device") { run.device.carry() }
        parts["the self-test's stub"] = world.stubKept
        return linkedMapOf(
            "format" to FORMAT,
            "scenario" to run.scenario.id,
            "kind" to "reboot",
            "next" to step.index + 1,
            "network" to world.network.name,
            "world" to parts,
            "ranSteps" to run.ranSteps.sorted(),
            "phasesMs" to LinkedHashMap(run.phasesMs),
            "elapsedMs" to elapsedMs,
            "phase" to run.phase
        )
    }

    /** A plain of step 20 as its height; the default terrain as null; any other terrain is not carried. */
    private fun terrain(terrain: Terrain): Double? {
        if (terrain.javaClass == Terrain::class.java) return null
        val plain = terrain as? SyntheticTerrain
        if (plain == null || plain.anchor != null || plain.sectors.isNotEmpty() || plain.bands.isNotEmpty() || plain.missing.isNotEmpty()) {
            throw IllegalStateException("a stated terrain other than a plain")
        }
        return plain.plainM
    }

    /** Takes up [checkpoint] in [run]'s new world, before the device's resumed start. */
    fun resume(run: ScenarioRun, checkpoint: JsonObject) {
        check(checkpoint.long("format") == FORMAT) { "the checkpoint's format ${checkpoint.long("format")} is not $FORMAT" }
        check(checkpoint.string("scenario") == run.scenario.id) { "the checkpoint is of ${checkpoint.string("scenario")}" }
        val world = run.world
        val parts = checkpoint.obj("world")
        world.network = World.Network.valueOf(checkpoint.string("network"))
        parts.raw("the terrain")?.let { world.terrain = SyntheticTerrain.plain((it as Number).toDouble()) }
        world.rules.resume(parts.obj("the servers"))
        world.clock.resume(parts.obj("the clock"))
        world.log.resume(parts.obj("the request log"))
        world.storage.resume(parts.obj("the storage"))
        world.stubKept = parts.raw("the self-test's stub") as String?
        run.ranSteps.addAll(checkpoint.list("ranSteps").map { (it as Long).toInt() })
        // An earlier phase's own phases keep their names after its number (`phase 1: start`).
        val earlier = checkpoint.int("phase")
        for ((k, v) in checkpoint.obj("phasesMs").toMap()) run.phasesMs[if (k.startsWith("phase ")) k else "phase $earlier: $k"] = v as Long
        run.phase = earlier + 1
    }

    /** The device part of [checkpoint], for the device's resumed start. */
    fun device(checkpoint: JsonObject): JsonObject = checkpoint.obj("world").obj("the device")

    private fun cannot() = "cannot be carried across a restart of the device (change emulator-driver, stage 5)"
}
