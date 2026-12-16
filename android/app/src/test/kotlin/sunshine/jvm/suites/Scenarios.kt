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
 * The suite `scenarios` on the JVM (design D2, D6.2): every Android scenario that is no case, no
 * timing scenario and not `@emulator`, each in a new Robolectric environment (a new application,
 * new files and preferences, a new WorkManager), as `node android/scripts/run.mjs scenarios`
 * selects them (DX-2). Gradle hands whole test classes to its JVMs (`--forks`), so the selected
 * scenarios are dealt to [PARTS] classes, every [PARTS]-th to one; each JVM adds its entries to the
 * part `jvm` (or `jvm-shard-<n>`). Nothing is retried (QA-3).
 */
class Scenarios {
    /** One scenario's test: its id is the parameter, and the test's name. */
    abstract class One(private val id: String) {
        @get:Rule
        val compose = createEmptyComposeRule()

        @Test
        fun scenario() {
            compose.mainClock.autoAdvance = false
            val outcome = Suites.run(Suites.Kind.SCENARIOS, id, JvmDevice(), compose)
            outcome.failedStep?.let { fail("step ${it.index} `${it.text}`: ${it.message}") }
        }
    }

    @RunWith(ParameterizedRobolectricTestRunner::class)
    @Config(qualifiers = QUALIFIERS, application = HarnessApplication::class)
    @GraphicsMode(GraphicsMode.Mode.NATIVE)
    class Part1(id: String) : One(id) {
        companion object {
            @JvmStatic
            @ParameterizedRobolectricTestRunner.Parameters(name = "{0}")
            fun parameters() = Suites.parameters(Suites.Kind.SCENARIOS, 1, PARTS)
        }
    }

    @RunWith(ParameterizedRobolectricTestRunner::class)
    @Config(qualifiers = QUALIFIERS, application = HarnessApplication::class)
    @GraphicsMode(GraphicsMode.Mode.NATIVE)
    class Part2(id: String) : One(id) {
        companion object {
            @JvmStatic
            @ParameterizedRobolectricTestRunner.Parameters(name = "{0}")
            fun parameters() = Suites.parameters(Suites.Kind.SCENARIOS, 2, PARTS)
        }
    }

    @RunWith(ParameterizedRobolectricTestRunner::class)
    @Config(qualifiers = QUALIFIERS, application = HarnessApplication::class)
    @GraphicsMode(GraphicsMode.Mode.NATIVE)
    class Part3(id: String) : One(id) {
        companion object {
            @JvmStatic
            @ParameterizedRobolectricTestRunner.Parameters(name = "{0}")
            fun parameters() = Suites.parameters(Suites.Kind.SCENARIOS, 3, PARTS)
        }
    }

    @RunWith(ParameterizedRobolectricTestRunner::class)
    @Config(qualifiers = QUALIFIERS, application = HarnessApplication::class)
    @GraphicsMode(GraphicsMode.Mode.NATIVE)
    class Part4(id: String) : One(id) {
        companion object {
            @JvmStatic
            @ParameterizedRobolectricTestRunner.Parameters(name = "{0}")
            fun parameters() = Suites.parameters(Suites.Kind.SCENARIOS, 4, PARTS)
        }
    }

    @RunWith(ParameterizedRobolectricTestRunner::class)
    @Config(qualifiers = QUALIFIERS, application = HarnessApplication::class)
    @GraphicsMode(GraphicsMode.Mode.NATIVE)
    class Part5(id: String) : One(id) {
        companion object {
            @JvmStatic
            @ParameterizedRobolectricTestRunner.Parameters(name = "{0}")
            fun parameters() = Suites.parameters(Suites.Kind.SCENARIOS, 5, PARTS)
        }
    }

    @RunWith(ParameterizedRobolectricTestRunner::class)
    @Config(qualifiers = QUALIFIERS, application = HarnessApplication::class)
    @GraphicsMode(GraphicsMode.Mode.NATIVE)
    class Part6(id: String) : One(id) {
        companion object {
            @JvmStatic
            @ParameterizedRobolectricTestRunner.Parameters(name = "{0}")
            fun parameters() = Suites.parameters(Suites.Kind.SCENARIOS, 6, PARTS)
        }
    }

    companion object {
        /** The test classes that Gradle deals to its JVMs: twice the default 3 forks. */
        const val PARTS = 6

        /** The default window of STEPS.md 4.1: 400 × 850 dp, portrait, at the density of the device profile. */
        const val QUALIFIERS = "w400dp-h850dp-port-xhdpi"
    }
}
