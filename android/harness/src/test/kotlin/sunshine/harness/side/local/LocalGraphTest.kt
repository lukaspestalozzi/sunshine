package sunshine.harness.side.local

import androidx.test.core.app.ApplicationProvider
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import sunshine.harness.app.HarnessApplication
import sunshine.harness.run.Scenario
import sunshine.harness.world.World

/** The sampler of the app's process that tags each request (step 175, [LocalGraph.processes]). */
@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(application = HarnessApplication::class)
class LocalGraphTest {
    private val world =
        World(Scenario("t: graph", "t", "graph", emptyList(), "t.feature", 1, null, false, false, false, null, null, emptyList()))
            .also { it.log.process = LocalGraph.processes() }

    private val mapTile = "https://tile.opentopomap.org/13/4274/2891.png"

    @After
    fun endProcess() {
        ApplicationProvider.getApplicationContext<HarnessApplication>().endProcess()
    }

    private fun send(url: String) = world.log.add(world.clock.s.nowMs(), url, "GET", emptyMap())

    @Test
    fun theProcessOfARequestIsTheAppsGraph() {
        val app = ApplicationProvider.getApplicationContext<HarnessApplication>()
        assertNotNull("SunshineApplication holds its graph in a field of type AppGraph", LocalGraph.FIELD)
        assertEquals(0, send(mapTile).process)
        app.graph
        assertEquals(1, send(mapTile).process)
        assertEquals(1, send(mapTile).process)
        app.rebuildGraph()
        assertEquals(2, send(mapTile).process)
        app.endProcess()
        assertEquals(0, send(mapTile).process)
    }
}
