package sunshine.harness.device

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class KillLogTest {
    @Test
    fun theNewestKillOfTheProcessByItsPid() {
        val log = """
            --------- beginning of events
            12-20 21:04:11.512   612   640 I am_kill : [0,4321,com.sunshine.app,905,empty #17]
            12-20 21:04:12.001   612   640 I am_kill : [0,5555,com.other.app,999,empty #18]
            12-20 21:05:02.734   612   640 I am_kill : [0,4321,com.sunshine.app,0,kill background]
        """.trimIndent()
        assertEquals("kill background", KillLog.reason(log, 4321))
        assertEquals("empty #18", KillLog.reason(log, 5555))
        assertNull(KillLog.reason(log, 1))
    }

    @Test
    fun theReasonBeforeTheFieldsOfNewerLevels() {
        val log = "12-20 21:04:11.512   612   640 I am_kill : [0,4321,com.sunshine.app,915,empty #3,63212]"
        assertEquals("empty #3", KillLog.reason(log, 4321))
    }

    @Test
    fun onlyTheTrimOfAnEmptyProcessIsThePlatformsOwnEnd() {
        assertTrue(KillLog.trimOfEmpty("empty #17"))
        assertFalse(KillLog.trimOfEmpty("kill background"))
        assertFalse(KillLog.trimOfEmpty("cached #4"))
        assertFalse(KillLog.trimOfEmpty(null))
    }
}
