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
 * The suite `timing` on the JVM (design D2, D6.3): the timing scenarios (`@timing`), one after
 * another in one JVM, into the part `jvm-timing`. Steps 194 to 198 (`harness/steps/Timing.kt`)
 * start each work through the app's `Works` and time it with the app's stopwatch: 2 uncounted
 * and 5 counted runs, the median (STEPS.md 6.16). The emulator's timing run is the one whose
 * budgets count (BUDGET-2).
 */
@RunWith(ParameterizedRobolectricTestRunner::class)
@Config(qualifiers = Scenarios.QUALIFIERS, application = HarnessApplication::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
class Timing(private val id: String) {
    @get:Rule
    val compose = createEmptyComposeRule()

    @Test
    fun scenario() {
        compose.mainClock.autoAdvance = false
        val device = JvmDevice()
        val outcome = Suites.run(Suites.Kind.TIMING, id, device, LocalAppSide(device, compose))
        outcome.failedStep?.let { fail("step ${it.index} `${it.text}`: ${it.message}") }
    }

    companion object {
        @JvmStatic
        @ParameterizedRobolectricTestRunner.Parameters(name = "{0}")
        fun parameters() = Suites.parameters(Suites.Kind.TIMING)
    }
}
