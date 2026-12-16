package sunshine.harness.run

/**
 * The real-time limits of the harness (STEPS.md 5.5, design D5.3): how long one step may wait for
 * idle. A step that reaches its limit fails and names what the app was still doing; a limit never
 * moves S and is never a pass.
 */
object Limits {
    /** The limit of a step, in ms of real time. */
    const val STEP_MS = 60_000L

    /** The limit in the scenarios of the capabilities whose work is long (a whole `Sun & shade` day, a region). */
    const val LONG_STEP_MS = 300_000L

    /** The capabilities whose scenarios have [LONG_STEP_MS]. */
    val LONG_CAPABILITIES = setOf("sun-and-shade-overlay", "offline-regions", "performance")

    /**
     * The limit of each step of [scenario]. A self-test scenario may set a shorter one with the tag
     * `@limit-<n>s`, so that its proof that a step reaches its limit takes seconds, not a minute; the
     * scenarios of the specs have no such tag (the generator writes none).
     */
    fun stepMs(scenario: Scenario): Long {
        val selfTestLimit = scenario.tagValue("limit-")?.removeSuffix("s")?.toLongOrNull()
        if (selfTestLimit != null && scenario.capability.startsWith(SELFTEST_PREFIX)) return selfTestLimit * 1000
        return if (scenario.capability in LONG_CAPABILITIES) LONG_STEP_MS else STEP_MS
    }

    /** The self-test's capabilities begin so (`selftest/<feature>`, android/scripts/features.mjs). */
    const val SELFTEST_PREFIX = "selftest"
}
