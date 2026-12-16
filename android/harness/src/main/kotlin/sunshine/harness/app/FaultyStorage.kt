package sunshine.harness.app

import android.content.Context
import sunshine.app.platform.AndroidStorage
import sunshine.harness.world.World

/**
 * The app's storage in a scenario run (design D5.2): the real `AndroidStorage` (on the JVM over
 * Robolectric's files and SQLite), wrapped so that steps 34, 38 (full), 41, 61, 219 and 248 can
 * make it low, full, refused or failing, end the process during a write, and record each read of a
 * kept tile. Package 02 writes the pass-through; package 07 adds the faults.
 */
class FaultyStorage(context: Context, private val world: World) : AndroidStorage(context) {
    /** The world whose storage conditions this storage follows. */
    val owner: World get() = world
}
