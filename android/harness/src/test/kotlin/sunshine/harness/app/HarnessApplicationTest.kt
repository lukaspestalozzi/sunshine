package sunshine.harness.app

import androidx.test.core.app.ApplicationProvider
import androidx.work.WorkManager
import org.junit.After
import org.junit.Assert.assertNotSame
import org.junit.Assert.assertSame
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import sunshine.app.platform.AndroidStorage
import sunshine.app.platform.WorkManagerWork

@RunWith(RobolectricTestRunner::class)
@Config(application = HarnessApplication::class)
class HarnessApplicationTest {
    private val app: HarnessApplication = ApplicationProvider.getApplicationContext()

    @After
    fun close() {
        (app.platform as HarnessPlatform).close()
    }

    @Test
    fun thePlatformIsTheHarnessesAndIsBuiltAtTheLaunch() {
        var built = 0
        val clock = SimulatedClock(SimulatedClock.DEFAULT_START_MS + 60_000)
        app.platformFactory = {
            built++
            HarnessPlatform(it, clock = clock)
        }
        // The process started without building it (startProcess does nothing).
        assertTrue(built == 0)
        val platform = app.graph.platform
        assertTrue(platform is HarnessPlatform)
        assertSame(clock, platform.clock)
        assertSame(platform, app.platform)
        assertTrue(built == 1)
        assertTrue(platform.hook != null)
        assertTrue(platform.storage is AndroidStorage)
        assertTrue(platform.work is WorkManagerWork)
        // WorkManager runs in its test mode, started before the app's WorkManagerWork.
        assertTrue(WorkManager.isInitialized())
        WorkManager.getInstance(app)
    }

    @Test
    fun rebuildingTheGraphDropsItAndKeepsThePlatform() {
        val first = app.graph
        val second = app.rebuildGraph()
        assertNotSame(first, second)
        assertSame(second, app.graph)
        assertSame(first.platform, second.platform)
    }
}
