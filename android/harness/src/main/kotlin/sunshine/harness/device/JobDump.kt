package sunshine.harness.device

/**
 * The platform's `dumpsys jobscheduler` as the driver reads it (change emulator-driver, stage 4,
 * L6): the id of an app's registered job, which the platform changes after a process end or a stop.
 */
object JobDump {
    /**
     * The id of the first job of [uid] in [dump]: `JOB #u0a145/3:` (API 29 to 33) or
     * `JOB androidx.work.systemjobscheduler:u0a234/3` (API 34 and later, with a namespace). Null
     * when the app has none.
     */
    fun jobId(dump: String, uid: Int): String? {
        val user = "u${uid / 100_000}a${uid % 100_000 - 10_000}"
        val header = Regex("""^\s*JOB (?:#|[\w.]+:)${Regex.escape(user)}/(-?\d+)\b""")
        return dump.lineSequence().firstNotNullOfOrNull { header.find(it)?.groupValues?.get(1) }
    }
}
