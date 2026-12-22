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
    fun jobId(dump: String, uid: Int): String? = dump.lineSequence().firstNotNullOfOrNull { header(uid).find(it)?.groupValues?.get(1) }

    /** The first line of [uid]'s job in [dump], trimmed, for a failure's text; null when the app has none. */
    fun jobLine(dump: String, uid: Int): String? = dump.lineSequence().firstOrNull { header(uid).containsMatchIn(it) }?.trim()

    /**
     * Whether `cmd jobscheduler run` without `-f` refused the job because its constraints do not
     * hold ("Job not running as it has functional constraints but --force not specified", probe
     * N-c on API 31 and 29), as opposed to running it ("Running job").
     */
    fun runRefused(answer: String): Boolean = answer.contains("constraints") && !answer.startsWith("Running job")

    private fun header(uid: Int): Regex {
        val user = "u${uid / 100_000}a${uid % 100_000 - 10_000}"
        return Regex("""^\s*JOB (?:#|[\w.]+:)${Regex.escape(user)}/(-?\d+)\b""")
    }
}
