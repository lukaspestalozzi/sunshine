package sunshine.harness.run

import android.os.Bundle
import android.os.Parcel
import java.util.Base64
import sunshine.harness.stub.StubApp
import sunshine.harness.world.Terrain
import sunshine.harness.world.World

/**
 * The checkpoint of a real end of the app's process (change `emulator-real-ends`, design D3): what
 * the next phase needs to go on with the scenario, as JSON, and what it does with it.
 *
 * It carries S and the world's clock, the request log, the network as the servers see it, what the
 * scenario stored, the device part's own ([sunshine.harness.device.Device.carry]: the positions),
 * the self-test's stub, the state that the platform keeps for the app's activity (parcelled), the
 * steps that ran and the run's phases. What the app reported through the hook belongs to the
 * process that reported it: a new process reports anew, so the hook starts empty. Every other part
 * of the world that holds something at that moment (a rule of the servers, a held request, a stated
 * terrain or horizon, a storage condition) is not carried: the step fails and names it.
 */
object Carry {
    const val FORMAT = 1L

    /** The checkpoint of [run] at [end], during its step [step]. */
    fun checkpoint(run: ScenarioRun, step: CompiledStep, end: RealEnd, elapsedMs: Long): Map<String, Any?> {
        val world = run.world
        val parts = linkedMapOf<String, Any?>()
        fun part(name: String, block: () -> Any?) {
            parts[name] = try {
                block()
            } catch (e: StepFailed) {
                throw e
            } catch (e: Exception) {
                throw StepFailed("$name holds ${e.message ?: e.toString()}, which ${cannot()}")
            }
        }
        if (!world.rules.untouched() || world.servers.override != null) throw StepFailed("the servers' rules ${cannot()}")
        if (world.servers.heldRequests().isNotEmpty()) throw StepFailed("a held request ${cannot()}")
        if (world.terrain.javaClass != Terrain::class.java) throw StepFailed("a stated terrain ${cannot()}")
        if (!world.horizons.isEmpty()) throw StepFailed("a stated horizon or sun ${cannot()}")
        part("the clock") { world.clock.carry() }
        part("the request log") { world.log.carry(world.clock.s.nowMs()) }
        part("the storage") { world.storage.carry() }
        part("the device") { run.device.carry() }
        part("the self-test's stub") { StubApp.current?.carry() }
        return linkedMapOf(
            "format" to FORMAT,
            "scenario" to run.scenario.id,
            "kind" to end.kind.word,
            "next" to step.index,
            "rerun" to end.rerun,
            "returnToFront" to end.returnToFront,
            "network" to world.network.name,
            "world" to parts,
            "saved" to end.saved?.let { parcel(it) },
            "ranSteps" to run.ranSteps.sorted(),
            "phasesMs" to LinkedHashMap(run.phasesMs),
            "elapsedMs" to elapsedMs,
            "phase" to run.phase
        ).also { if (!end.rerun) it["next"] = step.index + 1 }
    }

    /** Takes up [checkpoint] in [run]'s new world, after the device's start. */
    fun resume(run: ScenarioRun, checkpoint: JsonObject) {
        check(checkpoint.long("format") == FORMAT) { "the checkpoint's format ${checkpoint.long("format")} is not $FORMAT" }
        check(checkpoint.string("scenario") == run.scenario.id) { "the checkpoint is of ${checkpoint.string("scenario")}" }
        val world = run.world
        val parts = checkpoint.obj("world")
        world.network = World.Network.valueOf(checkpoint.string("network"))
        world.clock.resume(parts.obj("the clock"))
        world.log.resume(parts.obj("the request log"))
        world.storage.resume(parts.obj("the storage"))
        run.device.resume(parts.obj("the device").toMap())
        if (parts.has("the self-test's stub")) {
            val stub = StubApp.current ?: throw IllegalStateException("the checkpoint holds a stub, and no self-test runs")
            stub.resume(parts.obj("the self-test's stub"))
        }
        run.ranSteps.addAll(checkpoint.list("ranSteps").map { (it as Long).toInt() })
        // An earlier phase's own phases keep their names after its number (`phase 1: start`).
        val earlier = checkpoint.int("phase")
        for ((k, v) in checkpoint.obj("phasesMs").toMap()) run.phasesMs[if (k.startsWith("phase ")) k else "phase $earlier: $k"] = v as Long
    }

    /** The saved state of the activity in the checkpoint, read back with [loader], or null. */
    fun saved(checkpoint: JsonObject, loader: ClassLoader): Bundle? = checkpoint.stringOrNull("saved")?.let { unparcel(it, loader) }

    private fun cannot() = "cannot be carried across a real end of the app's process (change `emulator-real-ends`)"

    /** [state] as the platform keeps it: parcelled, as Base64. */
    fun parcel(state: Bundle): String {
        val p = Parcel.obtain()
        try {
            p.writeBundle(state)
            return Base64.getEncoder().encodeToString(p.marshall())
        } finally {
            p.recycle()
        }
    }

    fun unparcel(text: String, loader: ClassLoader): Bundle {
        val bytes = Base64.getDecoder().decode(text)
        val p = Parcel.obtain()
        try {
            p.unmarshall(bytes, 0, bytes.size)
            p.setDataPosition(0)
            return p.readBundle(loader) ?: Bundle()
        } finally {
            p.recycle()
        }
    }
}
