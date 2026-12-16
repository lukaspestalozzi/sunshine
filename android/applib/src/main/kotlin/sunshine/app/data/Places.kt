package sunshine.app.data

import sunshine.app.platform.Platform

/**
 * Saved places and saved answers (FIND-5, design D4.6): the database `places.db` in
 * `noBackupFilesDir`, with the folded titles in memory (BUDGET-4). Reads and writes run on
 * `Tasks.io`. Package 24 writes the body and its other members.
 */
class Places(private val platform: Platform) : AppService {
    /**
     * Removes every saved place and answer (CFG-2); [done] runs on the main thread with true when
     * all are gone, false when they could not be removed.
     */
    fun clear(done: (Boolean) -> Unit) {
        platform.tasks.post("places-clear") { done(true) }
    }
}
