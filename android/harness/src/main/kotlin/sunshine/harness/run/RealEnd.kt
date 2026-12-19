package sunshine.harness.run

import android.os.Bundle

/**
 * A real end of the app's process (change `emulator-real-ends`, design D1, D2): thrown by the
 * emulator's device part where the platform itself must end the app's process, which is the
 * instrumentation's, before it lets the platform do so. [ScenarioRun] catches it, writes the
 * checkpoint ([Carry]), tells the host (its `onRealEnd`) and then runs [act]: a withdrawal ends the
 * process there and then; after the others [act] returns and the run ends this phase. The host
 * does its part and starts the next phase, which goes on from the checkpoint.
 *
 * Never thrown on the JVM, whose models end no process.
 */
class RealEnd(
    val kind: Kind,
    /** The interrupted step runs again in the next phase: its rest (a withdrawal's grants) is done then. */
    val rerun: Boolean,
    /** After the step's run again, the app returns to the front (the user comes back from the system settings). */
    val returnToFront: Boolean,
    /** The state that the platform keeps for the app's activity, carried to its next start; null for none. */
    val saved: Bundle?,
    /** The platform's action that ends the process, run after the checkpoint is written and sent. */
    val act: () -> Unit
) : RuntimeException("the app's process ends for real (${kind.word})") {
    enum class Kind(val word: String) {
        /** The platform ends the process at the action (a withdrawn permission); the host waits until it is gone. */
        ENDED("ended"),

        /** The phase ends with the app closed while it held a grant once; the host waits until the platform takes it back. */
        ONCE("once"),

        /** The phase ends with the app closed; the host installs the update APK over it. */
        UPDATE("update")
    }
}
