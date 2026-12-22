package sunshine.harness.device

/**
 * SystemUI's process after a restart of the device. At a boot on CI its KeyguardService sometimes
 * does not answer within the platform's 20 s: the platform ends SystemUI for it, 28 s after its
 * start, and the SystemUI that comes back shows the keyguard over the app that a step has launched
 * by then (`paused stopped saved started resumed`). A user finds the device after a restart
 * unlocked (STEPS.md 4.1), so the first step after a restart waits until that window is over.
 */
object SystemUi {
    const val PROCESS = "com.android.systemui"

    /** How long SystemUI must have run before the driver dismisses the keyguard, in s. */
    const val SETTLE_S = 40

    /** The kernel's clock ticks a second in `/proc` (USER_HZ), the same on every Android device. */
    private const val TICKS_PER_S = 100.0

    /**
     * The age in s of the process whose `/proc/<pid>/stat` reads [stat], at [elapsedMs] since the
     * boot; null when the process ended before it was read. The start is the file's field 22; the
     * name before it, in brackets, may hold spaces.
     */
    fun ageS(stat: String, elapsedMs: Long): Double? {
        val fields = stat.substringAfterLast(") ", "").trim().split(' ')
        val start = fields.getOrNull(START_AFTER_NAME)?.toLongOrNull() ?: return null
        return elapsedMs / 1000.0 - start / TICKS_PER_S
    }

    /** Field 22 of the file, counted from field 3, the first after the name. */
    private const val START_AFTER_NAME = 19
}
