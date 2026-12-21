package sunshine.harness.remote

import android.os.Bundle
import android.os.IBinder

/**
 * What a process of the app's agent build takes from the driver when it attaches, before it builds
 * anything (change emulator-driver, O7): S, the number of this attach within the run, the network
 * as the driver's radio has it, and the self-test's stage. Whoever starts the process, the app
 * never runs a moment on defaults.
 *
 * The answer of the attach is either a start state with the world's Binder, or "no run": no
 * scenario is in progress, and the process ends at once.
 */
data class StartState(
    /** S at the attach (STEPS.md 5.1). */
    val s: Long,
    /** 1 for the run's first process, then one more for each process that attaches (R4, stage 4). */
    val attach: Int,
    val online: Boolean,
    val metered: Boolean,
    /** The self-test's stage, or null outside the self-test. */
    val stage: String?,
    /** True where the scenario has step 239: the app's process judges each frame of the map (O4). */
    val judgeFrames: Boolean = false
) {
    /** The answer of an attach: the world's Binder and the start state, or no run ([Answer.NoRun]). */
    sealed interface Answer {
        data class Run(val world: IBinder, val start: StartState) : Answer

        data object NoRun : Answer

        /**
         * A scenario's phase ended with a restart of the device and the next has not yet begun
         * (change emulator-driver, stage 5, L12): the process asks again a little later.
         */
        data object Resuming : Answer
    }

    companion object {
        private const val NO_RUN = "start.noRun"
        private const val RESUMING = "start.resuming"
        private const val WORLD = "start.world"
        private const val S = "start.s"
        private const val ATTACH = "start.attach"
        private const val ONLINE = "start.online"
        private const val METERED = "start.metered"
        private const val STAGE = "start.stage"
        private const val JUDGE_FRAMES = "start.judgeFrames"

        fun write(answer: Answer): Bundle = Bundle().apply {
            when (answer) {
                Answer.NoRun -> putBoolean(NO_RUN, true)

                Answer.Resuming -> putBoolean(RESUMING, true)

                is Answer.Run -> {
                    putBinder(WORLD, answer.world)
                    putLong(S, answer.start.s)
                    putInt(ATTACH, answer.start.attach)
                    putBoolean(ONLINE, answer.start.online)
                    putBoolean(METERED, answer.start.metered)
                    putString(STAGE, answer.start.stage)
                    putBoolean(JUDGE_FRAMES, answer.start.judgeFrames)
                }
            }
        }

        fun read(bundle: Bundle): Answer {
            if (bundle.getBoolean(NO_RUN)) return Answer.NoRun
            if (bundle.getBoolean(RESUMING)) return Answer.Resuming
            val world = requireNotNull(bundle.getBinder(WORLD)) { "the attach's answer has neither the world nor \"no run\"" }
            require(bundle.containsKey(S) && bundle.containsKey(ATTACH)) { "the attach's answer has no start state" }
            return Answer.Run(
                world,
                StartState(
                    s = bundle.getLong(S),
                    attach = bundle.getInt(ATTACH),
                    online = bundle.getBoolean(ONLINE),
                    metered = bundle.getBoolean(METERED),
                    stage = bundle.getString(STAGE),
                    judgeFrames = bundle.getBoolean(JUDGE_FRAMES)
                )
            )
        }
    }
}
