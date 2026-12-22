package sunshine.jvm.suites

import androidx.compose.ui.test.junit4.createEmptyComposeRule
import androidx.test.core.app.ApplicationProvider
import org.junit.Assert.fail
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.ParameterizedRobolectricTestRunner
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import sunshine.harness.app.HarnessApplication
import sunshine.harness.device.Device
import sunshine.harness.run.SelfTest as Check
import sunshine.harness.run.Suites
import sunshine.harness.side.local.Sides
import sunshine.harness.stub.StubActivity
import sunshine.harness.stub.StubApp
import sunshine.harness.stub.StubWorld
import sunshine.jvm.device.JvmDevice

/**
 * The suite `selftest` on the JVM (design D6.2, GEN-13): the self-test's scenarios
 * (the feature files of `android/harness/src/main/assets/selftest/`) against the stub, each as it expects
 * (passing, or failing at its `@fails-at-<n>` step with its sentence), into the part `selftest`;
 * then, as the last test, the checks after the suite, with `--complete` the completeness of the
 * step definitions. The checks are a test of their own and not an `@AfterClass`: under the
 * parameterized runner, `@AfterClass` runs after every scenario.
 */
@RunWith(ParameterizedRobolectricTestRunner::class)
@Config(qualifiers = Scenarios.QUALIFIERS, application = HarnessApplication::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
class SelfTest(private val id: String) {
    @get:Rule
    val compose = createEmptyComposeRule()

    @Test
    fun scenario() {
        if (id == AFTER_ALL) return afterAll()
        compose.mainClock.autoAdvance = false
        val device = JvmDevice()
        device.process.activityClass = StubActivity::class.java
        val scenario = Suites.file(Suites.Kind.SELFTEST).scenarios.first { it.id == id }
        try {
            val outcome =
                Suites.run(Suites.Kind.SELFTEST, id, device, Sides.of(device, compose)) { run ->
                    StubApp.current =
                        StubApp(StubWorld.Local(run.world), ApplicationProvider.getApplicationContext(), scenario.tagValue("stage-"))
                }
            Check.verdict(scenario, outcome)?.let { fail(it) }
        } finally {
            StubApp.current = null
        }
    }

    private fun afterAll() {
        val problems =
            Check.afterAll(
                Suites.file(Suites.Kind.SELFTEST),
                Suites.registry(),
                Suites.reports,
                Device.Kind.JVM,
                complete = System.getProperty("sunshine.complete") == "true",
                selected = Suites.selected(Suites.Kind.SELFTEST)
            )
        if (problems.isNotEmpty()) fail("the self-test's checks after the suite:\n" + problems.joinToString("\n"))
    }

    companion object {
        /** The last parameter: the checks after the suite. */
        const val AFTER_ALL = "selftest: the checks after the suite"

        @JvmStatic
        @ParameterizedRobolectricTestRunner.Parameters(name = "{0}")
        fun parameters() = Suites.parameters(Suites.Kind.SELFTEST) + listOf(arrayOf<Any>(AFTER_ALL))
    }
}
