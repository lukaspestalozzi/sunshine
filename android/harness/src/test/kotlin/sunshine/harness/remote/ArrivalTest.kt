package sunshine.harness.remote

import android.os.Bundle
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import sunshine.harness.run.Scenario
import sunshine.harness.world.World

/**
 * A process of the app arrives and ends across the seam (change emulator-driver, stage 4.1,
 * design-stages-4-5.md L2 and L3): the arrival is held until the driver takes it, a new process
 * counts its reports from 0, and the timers of a process that ended never fire into the next.
 */
@RunWith(RobolectricTestRunner::class)
class ArrivalTest {
    private val world =
        World(Scenario("t: arrival", "t", "arrival", emptyList(), "t.feature", 1, null, false, false, false, null, null, emptyList()))

    /** The agent's endpoint: records the timers that fire into it. */
    private val fired = ArrayList<Long>()
    private val server = WorldServer(
        world,
        Rpc.Endpoint { method, args ->
            if (method == SeamMethods.FIRE) fired.add(args.getLong(SeamMethods.ID))
            Bundle()
        },
        { _, e -> throw e }
    )

    private fun schedule(id: Long, delayMs: Long) {
        server.handle(
            SeamMethods.SCHEDULE,
            Bundle().apply {
                putLong(SeamMethods.ID, id)
                putLong(SeamMethods.DELAY, delayMs)
                putString(SeamMethods.LABEL, "timer $id")
            }
        )
    }

    @Test
    fun anArrivalIsHeldUntilTheDriverTakesItAndCountsItsReportsFromZero() {
        server.reportsReceived.set(7)
        val take = CountDownLatch(1)
        val arrived = ArrayList<Pair<Int, Int>>()
        server.arrived = { number, pid ->
            arrived.add(number to pid)
            take.await(5, TimeUnit.SECONDS)
        }
        val returned = CountDownLatch(1)
        Thread {
            server.handle(
                SeamMethods.ARRIVED,
                Bundle().apply {
                    putInt(SeamMethods.ID, 2)
                    putInt(SeamMethods.VALUE, 4321)
                }
            )
            returned.countDown()
        }.start()
        assertFalse("the call returns only once the driver took the process", returned.await(200, TimeUnit.MILLISECONDS))
        take.countDown()
        assertTrue(returned.await(5, TimeUnit.SECONDS))
        assertEquals(listOf(2 to 4321), arrived)
        assertEquals(0L, server.reportsReceived.get())
    }

    @Test
    fun aRequestIsTaggedWithTheProcessThatSendsIt() {
        var number = 1
        val agent = Rpc.Endpoint { _, _ -> Bundle() }
        val side = RemoteAppSide(agent, staysLocal = null, connectSeam = {}, epoch = { number })
        side.prepare(world) { _, e -> throw e }

        fun process() = world.log.add(0, "https://tile.opentopomap.org/13/4274/2891.png", "GET", emptyMap()).process
        assertEquals(1, process())
        number = 2
        assertEquals("step 175 counts within each launch", 2, process())
    }

    @Test
    fun theTimersOfAProcessThatEndedNeverFire() {
        val s = world.clock.s
        schedule(1, 1_000)
        schedule(2, 2_000)
        server.processEnded()
        // The next process numbers its timers from 1 again.
        schedule(1, 3_000)
        val target = s.nowMs() + 5_000
        while (s.advanceTo(target) < target) continue
        // Only the new process's timer: the ended process's two were cancelled.
        assertEquals(listOf(1L), fired)
    }
}
