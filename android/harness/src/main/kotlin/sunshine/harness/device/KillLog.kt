package sunshine.harness.device

/**
 * The platform's `am_kill` events (`logcat -b events -s am_kill`) as the driver reads them (change
 * emulator-driver, stage 4, N7): why the platform ended a process that no step asked to end.
 */
object KillLog {
    /** An event's fields, in logcat's formats (`I am_kill : [...]`, `am_kill: [...]`). */
    private val EVENT = Regex("""\bam_kill\s*:\s*\[(.*)]""")

    /**
     * The reason of the newest `am_kill` of [pid] in [log], or null without one. An event is
     * `am_kill: [user,pid,process,adj,reason]`, on newer levels with more fields after the reason
     * (API 29 to 37); the reason holds no comma.
     */
    fun reason(log: String, pid: Int): String? = log.lineSequence()
        .mapNotNull { line ->
            val fields = EVENT.find(line)?.groupValues?.get(1)?.split(",") ?: return@mapNotNull null
            if (fields.size >= 5 && fields[1].trim().toIntOrNull() == pid) fields[4].trim() else null
        }
        .lastOrNull()

    /**
     * Whether [reason] is the platform's trim of an empty process (`empty #17`): a process with no
     * activity, service or provider in use, which the platform may end at any time (N7).
     */
    fun trimOfEmpty(reason: String?): Boolean = reason != null && reason.startsWith("empty")
}
