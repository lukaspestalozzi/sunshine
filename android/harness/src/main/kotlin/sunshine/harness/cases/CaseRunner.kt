package sunshine.harness.cases

import java.io.File
import java.util.concurrent.atomic.AtomicBoolean
import java.util.concurrent.atomic.AtomicReference
import sunshine.core.Cancel
import sunshine.core.LatLon
import sunshine.core.TileDecoder

/**
 * The result of one case (`spec/cases/README.md` 2.8): it passes when every field of `[expected]`
 * passes; else [values] holds each value that failed, or [message] says why the case failed without
 * a comparison (an unknown kind, a malformed case, a tile outside its sets, a calculation that is
 * missing or that failed).
 */
class CaseOutcome(val name: String, val values: List<ValueFailure>, val message: String?, val durationMs: Long) {
    val passed: Boolean get() = values.isEmpty() && message == null

    /** The sentence of a failure (DX-5): every failed value with its expected and actual value and tolerance. */
    fun sentence(): String = when {
        passed -> "$name passed"
        values.isEmpty() -> "$name failed: $message"
        else -> "$name failed:" + (message?.let { "\n  $it" } ?: "") + values.joinToString("") { "\n  $it" }
    }
}

/**
 * Runs cases against the app's calculations (design D6.1, QA-4): reads each case strictly
 * ([CaseFile]), gives its input and its terrain to the calculation of its kind through the one
 * table [calc], and compares the result within the case's tolerance and no other ([KindChecks]).
 * A case is never skipped (QA-3). Each case gets its own tiles and terrain: it starts with empty
 * caches (QA-4). Trust-critical (QA-8).
 *
 * [root] is the repository (`sunshine.root`); [decoder] is the app's tile decoder
 * (`PlatformDecoder`), used for the pinned tiles only; [limitMs] is the real-time limit of one case's
 * calculation, after which it is cancelled and the case fails.
 */
class CaseRunner(
    private val root: File,
    private val calc: Calc = Calc(),
    decoder: () -> TileDecoder = { error("no tile decoder: this run reads no pinned tile") },
    private val limitMs: Long = LIMIT_MS
) {
    /** The app's decoder, made when the first pinned tile is decoded: a run without pinned tiles needs none. */
    private val tileDecoder by lazy(decoder)
    private val pinned by lazy { PinnedTiles(root, TileDecoder { tileDecoder.decode(it) }) }

    /** The folder of the case [name] in `spec/cases/` or `spec/extra-cases/`. */
    fun folder(name: String): File =
        CaseCatalog(root).folder(name) ?: throw IllegalArgumentException("no case $name in spec/cases/ or spec/extra-cases/")

    /** Runs the case [name]. */
    fun run(name: String): CaseOutcome = run(folder(name))

    /** Runs the case in [folder]. */
    fun run(folder: File): CaseOutcome {
        val started = System.nanoTime()
        val elapsed = { (System.nanoTime() - started) / 1_000_000L }
        val case = try {
            CaseFile.read(folder)
        } catch (e: Malformed) {
            return CaseOutcome(folder.name, emptyList(), "malformed: ${e.message}", elapsed())
        }
        val env = try {
            env(case)
        } catch (e: Malformed) {
            return CaseOutcome(case.name, emptyList(), "malformed: ${e.message}", elapsed())
        }
        val computed = compute(case, env)
        val outside = env.tiles.outside
        if (outside.isNotEmpty()) {
            val keys = outside.joinToString(", ") { KindChecks.keyText(it) }
            val why = if (case.dem.isEmpty()) "which it may not read (dem = [])" else "outside its sets ${case.dem.joinToString(" and ")}"
            return CaseOutcome(case.name, emptyList(), "read ${outside.size} tile(s) $why (README 2.4): $keys", elapsed())
        }
        val result = computed.getOrElse { e ->
            val message = when (e) {
                is NoCalculation -> e.message!!
                is TimeLimit -> e.message!!
                else -> "the calculation failed: $e".also { e.printStackTrace() }
            }
            return CaseOutcome(case.name, emptyList(), message, elapsed())
        }
        val values = try {
            KindChecks(case, env.tiles.reads).check(result)
        } catch (e: Exception) {
            e.printStackTrace()
            return CaseOutcome(case.name, emptyList(), "the result could not be checked: $e", elapsed())
        }
        return CaseOutcome(case.name, values, null, elapsed())
    }

    /** The case's tiles and synthetic ground (README 2.4, 2.5). */
    private fun env(case: Case): CaseEnv {
        val input = case.input
        val tiles = when {
            input is ElevationInput && input.samples != null -> CaseTiles.Sampled(input.samples)
            input is ElevationInput && input.recorded -> CaseTiles.Recorded()
            case.dem.isNotEmpty() -> pinned.forSets(case.dem)
            else -> CaseTiles.None()
        }
        val terrain = when (input) {
            is HorizonInput -> input.terrain
            is PointStateInput -> input.terrain
            is OverlayInput -> input.terrain
            else -> null
        }
        val ground = terrain?.let { SyntheticGround(it, anchor(input)!!) }
        return CaseEnv(case, tiles, ground, CANCEL_NEVER)
    }

    /** The calculation on a thread of its own, within [limitMs] of real time. */
    private fun compute(case: Case, env: CaseEnv): Result<Any> {
        val cancelled = AtomicBoolean(false)
        val own = CaseEnv(env.case, env.tiles, env.ground) { cancelled.get() }
        val box = AtomicReference<Result<Any>>()
        val worker = Thread({ box.set(runCatching { calc.compute(case.input, own) }) }, "case ${case.name}")
        worker.isDaemon = true
        worker.contextClassLoader = Thread.currentThread().contextClassLoader
        worker.start()
        worker.join(limitMs)
        if (worker.isAlive) {
            cancelled.set(true)
            worker.join(CANCEL_GRACE_MS)
            return Result.failure(
                TimeLimit("the calculation did not end within ${limitMs / 1000} s of real time (the case runner's limit)")
            )
        }
        return box.get()
    }

    private class TimeLimit(message: String) : RuntimeException(message)

    companion object {
        /** The real-time limit of one case's calculation: far above the budget of the whole run (design D6.1: 3 min). */
        const val LIMIT_MS = 300_000L
        private const val CANCEL_GRACE_MS = 5_000L
        private val CANCEL_NEVER = Cancel { false }

        /** The position at which a case's synthetic terrain is anchored (README 2.5), for its kinds. */
        fun anchor(input: KindInput): LatLon? = when (input) {
            is HorizonInput -> input.observer
            is PointStateInput -> input.position
            is OverlayInput -> input.centre
            else -> null
        }
    }
}
