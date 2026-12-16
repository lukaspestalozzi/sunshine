package sunshine.app.platform

/**
 * Background work that the platform resumes (ANDROID-3, REG-5, KEEP-3): the region downloads.
 */
interface BackgroundWork {
    /** Makes sure that the one download work is scheduled, with the constraints "network" and "storage not low". */
    fun ensureDownloadWork()

    fun cancelDownloadWork()

    /** Whether the platform's job scheduler counts the device's storage as low (KEEP-3), for the status line. */
    fun storageLow(): Boolean
}
