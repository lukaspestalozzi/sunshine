package sunshine.app.platform

import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import kotlin.concurrent.thread
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertSame
import org.junit.Assert.assertTrue
import org.junit.Test

class BusyTest {
    @Test
    fun countsWhatHasBegunAndNotEnded() {
        val busy = Busy()
        assertEquals(0, busy.count())
        val a = busy.begin("a")
        val b = busy.begin("b")
        assertEquals(2, busy.count())
        assertEquals(listOf("a", "b"), busy.labels())
        a.end()
        assertEquals(listOf("b"), busy.labels())
        assertTrue(a.ended)
        assertFalse(b.ended)
        b.end()
        assertEquals(0, busy.count())
    }

    @Test
    fun endingTwiceChangesNothing() {
        val busy = Busy()
        val a = busy.begin("a")
        a.end()
        val changes = busy.snapshot().changes
        a.end()
        assertEquals(changes, busy.snapshot().changes)
        assertEquals(0, busy.count())
    }

    @Test
    fun aPausedTokenWaitsAndDoesNotCount() {
        val busy = Busy()
        val a = busy.begin("tile job")
        a.pause("12/2137/1445")
        val paused = busy.snapshot()
        assertEquals(0, paused.count)
        assertEquals(listOf("tile job: waiting for 12/2137/1445"), paused.waiting)
        a.resume()
        assertEquals(1, busy.count())
        // Only a paused token resumes, only an active one pauses: a second resume is a no-op.
        val changes = busy.snapshot().changes
        a.resume()
        assertEquals(changes, busy.snapshot().changes)
        a.end()
        a.pause("nothing")
        assertEquals(0, busy.count())
        assertEquals(emptyList<String>(), busy.snapshot().waiting)
    }

    @Test
    fun everyChangeIsCounted() {
        val busy = Busy()
        val start = busy.snapshot().changes
        val a = busy.begin("a")
        a.pause("x")
        a.resume()
        a.end()
        assertEquals(start + 4, busy.snapshot().changes)
    }

    @Test
    fun awaitChangeReturnsAtTheChangeOrAtTheTimeout() {
        val busy = Busy()
        val seen = busy.snapshot().changes
        assertEquals(seen, busy.awaitChange(seen, 20))
        val started = CountDownLatch(1)
        val other =
            thread {
                started.countDown()
                Thread.sleep(50)
                busy.begin("late")
            }
        started.await(5, TimeUnit.SECONDS)
        val after = busy.awaitChange(seen, 10_000)
        assertEquals(seen + 1, after)
        other.join()
    }

    @Test
    fun theCurrentTokenIsThatOfTheWorkOnThisThread() {
        val busy = Busy()
        assertNull(busy.current())
        val a = busy.begin("a")
        val inside = busy.within(a) { busy.current() }
        assertSame(a, inside)
        assertNull(busy.current())
    }
}
