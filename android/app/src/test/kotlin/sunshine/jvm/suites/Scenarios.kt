package sunshine.jvm.suites

import androidx.compose.ui.test.junit4.createEmptyComposeRule
import org.junit.Assert.fail
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.ParameterizedRobolectricTestRunner
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import sunshine.harness.app.HarnessApplication
import sunshine.harness.run.Suites
import sunshine.harness.side.local.LocalAppSide
import sunshine.jvm.device.JvmDevice

/**
 * The suite `scenarios` on the JVM (design D2, D6.2): every Android scenario that is no case, no
 * timing scenario and not `@emulator`, each in a new Robolectric environment (a new application,
 * new files and preferences, a new WorkManager), as `node android/scripts/run.mjs scenarios`
 * selects them (DX-2), into the part `jvm` (or `jvm-shard-<n>`). One class, as D6.2 says: Gradle
 * deals whole classes to its JVMs, so the suite runs in one JVM whatever `--forks` says (reported
 * to the release package, which tunes forks and shards). Nothing is retried (QA-3).
 */
@RunWith(ParameterizedRobolectricTestRunner::class)
@Config(qualifiers = Scenarios.QUALIFIERS, application = HarnessApplication::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
class Scenarios(private val id: String) {
    @get:Rule
    val compose = createEmptyComposeRule()

    @Test
    fun scenario() {
        compose.mainClock.autoAdvance = false
        val device = JvmDevice()
        val outcome = Suites.run(Suites.Kind.SCENARIOS, id, device, LocalAppSide(device, compose))
        outcome.failedStep?.let { fail("step ${it.index} `${it.text}`: ${it.message}") }
    }

    companion object {
        /** The default window of STEPS.md 4.1 (design D6.2): 400 × 850 dp at the density of the device profile. */
        const val QUALIFIERS = "w400dp-h850dp-xhdpi"

        @JvmStatic
        @ParameterizedRobolectricTestRunner.Parameters(name = "{0}")
        fun parameters() = Suites.parameters(Suites.Kind.SCENARIOS)
    }
}
