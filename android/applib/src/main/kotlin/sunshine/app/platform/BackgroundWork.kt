package sunshine.app.platform

/**
 * Background work that the platform resumes (ANDROID-3, REG-5, KEEP-3): the region downloads.
 */
interface BackgroundWork {
    /** Makes sure that the one download work is scheduled, with the constraints "network" and "storage not low". */
    fun ensureDownloadWork()

    /**
     * Schedules the download work for a region just added: as [ensureDownloadWork], and where the
     * work is ending now, once more after it, so that the new region is not left to a work that
     * has already finished (package 30).
     */
    fun queueDownloadWork() = ensureDownloadWork()

    fun cancelDownloadWork()

    /** Whether the platform's job scheduler counts the device's storage as low (KEEP-3), for the status line. */
    fun storageLow(): Boolean

    /**
     * Calls [listener] on the main thread each time [storageLow] changes, so that the status line
     * follows it (KEEP-3): the platform may stop the work before its broadcast of the change
     * reaches the app. The answer ends the listening. By default nothing changes.
     */
    fun onStorageChange(listener: () -> Unit): Cancellable = Cancellable {}
}
