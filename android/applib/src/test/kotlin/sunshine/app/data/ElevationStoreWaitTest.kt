package sunshine.app.data

import android.content.Context
import android.os.Handler
import android.os.Looper
import androidx.test.core.app.ApplicationProvider
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import org.junit.Assert.assertEquals
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import sunshine.app.engine.EngineHook
import sunshine.app.engine.EnginePlatform
import sunshine.app.platform.AndroidStorage
import sunshine.app.platform.RealTasks
import sunshine.app.platform.Tasks
import sunshine.app.platform.runMainUntil
import sunshine.core.TileKey

/**
 * The store's wait and "idle" (Busy, design D5.3): a calculation whose tile is answered while it
 * enters its wait counts as busy from the answer on, so that "idle" never shows while it is about
 * to go on. A pause before the store's lock (as `Tasks.waiting` makes it) left such a moment: a
 * scenario then read the headline before its horizon was computed.
 */
@RunWith(RobolectricTestRunner::class)
class ElevationStoreWaitTest {
    private val context: Context = ApplicationProvider.getApplicationContext()

    /** Real tasks whose `waiting`, where something calls it, holds the thread after its pause until [gate] opens. */
    private class GatedTasks(val real: RealTasks) : Tasks by real {
        val entered = CountDownLatch(1)
        val gate = CountDownLatch(1)

        override fun <T> waiting(label: String, block: () -> T): T = real.waiting(label) {
            entered.countDown()
            gate.await(10, TimeUnit.SECONDS)
            block()
        }
    }

    @Test
    fun aCalculationWhoseTileArrivesWhileItEntersItsWaitCountsAsBusy() {
        val real = RealTasks(4, Handler(Looper.getMainLooper()))
        val tasks = GatedTasks(real)
        val clock = FakeClock()
        val http = FakeHttp(clock)
        val platform = EnginePlatform(tasks, 4, clock, http, FakeConnectivity(true), AndroidStorage(context), heightDecoder, EngineHook())
        val connectivity = Connectivity(platform)
        val scheduler = Scheduler(platform, connectivity)
        val tiles = TileStore(platform)
        val elevation = ElevationStore(platform, scheduler, tiles, connectivity)
        val key = TileKey(12, 2137, 1445)
        val after = CountDownLatch(1)
        var done = false
        // The job holds after its load, so that it is still running when the busy count is read.
        tasks.compute("job", { cancel -> elevation.loader().load(listOf(key), cancel).also { after.await(10, TimeUnit.SECONDS) } }) {
            done = true
        }
        runMainUntil { http.sent.any { it.url == ElevationStore.url(key) } }
        // The job waits for its tile: paused in the store's wait, or held where `Tasks.waiting` paused it.
        runMainUntil { tasks.entered.count == 0L || real.busy.snapshot().waiting.any { it.startsWith("job") } }
        http.sent.first { it.url == ElevationStore.url(key) }.answer(200, emptyMap(), demBody(5))
        runMainUntil { elevation.inMemory(key) != null }
        // Everything but the job has ended: the tile is answered and its io task's token is gone.
        runMainUntil { real.busy.labels().none { !it.startsWith("job") } }
        val busyWhileJobGoesOn = real.busy.count()
        tasks.gate.countDown()
        after.countDown()
        runMainUntil { done }
        elevation.close()
        scheduler.close()
        tiles.close()
        connectivity.close()
        real.shutdown()
        assertEquals("the job has its tile and goes on: it counts as busy", 1, busyWhileJobGoesOn)
    }
}
