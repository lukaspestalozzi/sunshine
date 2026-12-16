package sunshine.harness.world

import sunshine.harness.device.NotYet

/**
 * What the world puts into the app's storage before a launch (STEPS.md 4.5: steps 33 to 43, 207,
 * 257, 258) and the storage's conditions (low, full, refused, failing), which package 07 writes
 * through the app's own storage format. By default (4.1) the storage is a fresh install: nothing
 * stored, storage available and not low, with enough free space.
 */
class WorldStorage {
    /** The storage's condition: available and not low by default. */
    @Volatile var condition: StorageCondition = StorageCondition.AVAILABLE

    /** A step that stores data before a launch: package 07. */
    fun store(what: String): Unit = throw NotYet("storing $what before a launch", "07")
}

/** The storage's condition (step 38): sufficient, low, or full. */
enum class StorageCondition { AVAILABLE, LOW, FULL }
