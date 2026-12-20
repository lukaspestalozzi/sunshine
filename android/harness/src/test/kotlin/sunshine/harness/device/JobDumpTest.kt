package sunshine.harness.device

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class JobDumpTest {
    @Test
    fun theJobOfTheAppByItsUidOnApi29To33() {
        val dump = """
            Registered 2 jobs:
              JOB #u0a144/7: 1a2b3c com.other.app/androidx.work.impl.background.systemjob.SystemJobService
              JOB #u0a145/0: 4d5e6f com.sunshine.app/androidx.work.impl.background.systemjob.SystemJobService
                UID=10145 PID=-1 tag=*job*/com.sunshine.app/androidx.work.impl.background.systemjob.SystemJobService
        """.trimIndent()
        assertEquals("0", JobDump.jobId(dump, 10145))
    }

    @Test
    fun theJobInWorkManagersNamespaceOnApi34AndLater() {
        val dump = """
            Registered 1 jobs:
              JOB androidx.work.systemjobscheduler:u0a234/12: 7a8b com.sunshine.app/androidx.work.impl.background.systemjob.SystemJobService
        """.trimIndent()
        assertEquals("12", JobDump.jobId(dump, 10234))
    }

    @Test
    fun noJobOfTheApp() {
        val dump = "Registered 1 jobs:\n  JOB #u0a144/7: 1a2b com.other.app/x.Service"
        assertNull(JobDump.jobId(dump, 10145))
        assertNull(JobDump.jobId("", 10145))
    }

    @Test
    fun anotherUsersUidIsNotTheApp() {
        val dump = "  JOB #u10a145/3: 1a2b com.sunshine.app/x.Service"
        assertNull(JobDump.jobId(dump, 10145))
        assertEquals("3", JobDump.jobId(dump, 1_010_145))
    }
}
