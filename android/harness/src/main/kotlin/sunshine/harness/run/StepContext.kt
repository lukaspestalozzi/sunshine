package sunshine.harness.run

import androidx.compose.ui.test.junit4.ComposeTestRule
import sunshine.harness.device.Device
import sunshine.harness.ui.Tree
import sunshine.harness.world.World

/**
 * What a step definition works with (design D6.2): the step as compiled, its parameters, the
 * world, the device, the app's semantics tree, and S. A definition does its action, or reads the
 * state at idle and checks it; it never waits for a state to appear (STEPS.md 5.2). Its failure
 * is [fail] with the check's own sentence, naming expected and actual.
 */
class StepContext internal constructor(
    /** The scenario's run. */
    val run: ScenarioRun,
    /** The step as compiled. */
    val step: CompiledStep
) {
    val world: World get() = run.world
    val device: Device get() = run.device
    val compose: ComposeTestRule get() = run.compose
    val tree: Tree get() = run.tree

    /**
     * Whether this step adds the settle second σ (STEPS.md 5.3). Set from the step's S column; a
     * step whose column says `0; σ for …` sets it in its definition.
     */
    var settle: Boolean = step.settle == Settle.ALWAYS

    /** Whether parameter [i] (counted from 0, in the order of the pattern) is written. */
    fun has(i: Int): Boolean = step.args.getOrNull(i) != null

    /** Parameter [i] as captured. */
    fun arg(i: Int): Arg = step.args.getOrNull(i) ?: throw IllegalStateException("step ${step.number}: parameter ${i + 1} is not written")

    /** Parameter [i], read as its type (`Params.read`). */
    inline fun <reified T> param(i: Int): T {
        val value = Params.read(arg(i))
        return value as? T
            ?: throw IllegalStateException(
                "step ${step.number}: parameter ${i + 1} is a ${value::class.simpleName}, not a ${T::class.simpleName}"
            )
    }

    /** The word written for alternative [i] (`a/b`), or null inside an absent optional part. */
    fun alt(i: Int): String? = step.alts.getOrNull(i)

    /** Whether optional part [i] (`( … )`) is written. */
    fun opt(i: Int): Boolean = step.opts.getOrNull(i) ?: false

    /** The data table, the header row first. */
    val table: List<List<String>> get() = step.table

    /** Fails the step with [message], the check's own sentence. */
    fun fail(message: String): Nothing = throw StepFailed(message)

    /** Fails the step with [message] unless [condition] holds. */
    inline fun expect(condition: Boolean, message: () -> String) {
        if (!condition) fail(message())
    }

    /** Advances S by [ms] (STEPS.md 5.4), with T in lockstep, waiting for idle at every due instant. */
    fun advance(ms: Long) = run.advance(ms)

    /** Waits until the app is idle (STEPS.md 5.2). */
    fun idle() = run.waitIdle()
}

/** A step's check failed: the message names expected and actual. */
class StepFailed(message: String) : AssertionError(message)
