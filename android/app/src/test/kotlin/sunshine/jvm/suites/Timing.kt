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
import sunshine.jvm.device.JvmDevice

/**
 * The suite `timing` on the JVM (design D2, D6.3): the timing scenarios (`@timing`), one after
 * another in one JVM, into the part `jvm-timing`. Package 13 adds what the timing steps need; the
 * emulator's timing run is the one whose budgets count (BUDGET-2).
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
        val outcome = Suites.run(Suites.Kind.TIMING, id, JvmDevice(), compose)
        outcome.failedStep?.let { fail("step ${it.index} `${it.text}`: ${it.message}") }
    }

    companion object {
        @JvmStatic
        @ParameterizedRobolectricTestRunner.Parameters(name = "{0}")
        fun parameters() = Suites.parameters(Suites.Kind.TIMING)
    }
}
