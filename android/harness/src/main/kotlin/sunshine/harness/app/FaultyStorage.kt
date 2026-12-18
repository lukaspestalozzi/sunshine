package sunshine.harness.app

import android.content.Context
import java.io.File
import java.io.FileOutputStream
import java.io.IOException
import sunshine.app.platform.AndroidStorage
import sunshine.harness.run.StoredWord
import sunshine.harness.world.StorageCondition
import sunshine.harness.world.StoredFormats
import sunshine.harness.world.World

/**
 * The app's storage in a scenario run (design D5.2): the real `AndroidStorage` (on the JVM over
 * Robolectric's files and SQLite, on the emulator over the device's), wrapped so that the world's
 * storage ([World.storage]) can make it full, failing or ending during a write, and so that each
 * read of a kept tile is recorded:
 *
 * - **Full** (step 38): no file can be written; [writeWhole] throws as a full device does, and the
 *   file stays as it was.
 * - **A removal that fails** (step 41): the next removal of the saved places (their database,
 *   `places.db` and its journal files) leaves them and returns false; the next removal of browsed
 *   tiles leaves one tile's file (the first that it would remove) and returns false, so that some
 *   stay (REG-7).
 * - **An armed end** (steps 61, 219; KEEP-2): the app's next write of the armed file stops after
 *   part of its bytes, in the temporary file beside it, which stays (with a power loss empty: what
 *   was not synced is lost); the armed end's action runs and the write throws. Package 08 arms it
 *   and ends the process.
 * - **Reads of kept tiles** (step 248): each [readWhole] of a tile's file that finds it is recorded
 *   with its instant of S.
 *
 * The low-storage condition is the platform's (the job scheduler's): it changes nothing here.
 */
class FaultyStorage(private val context: Context, private val world: World) : AndroidStorage(context) {
    /** The world whose storage conditions this storage follows. */
    val owner: World get() = world

    override fun writeWhole(target: File, bytes: ByteArray) {
        val storage = world.storage
        if (storage.condition == StorageCondition.FULL) throw IOException("ENOSPC (No space left on device): $target (the storage is full)")
        val end = storage.takeEnd(target) ?: return super.writeWhole(target, bytes)
        val folder = target.absoluteFile.parentFile ?: throw IOException("no folder for $target")
        if (!folder.isDirectory) folder.mkdirs()
        val temporary = File.createTempFile(".${target.name}.", ".partial", folder)
        FileOutputStream(temporary).use { out ->
            if (!end.powerLoss) {
                out.write(bytes, 0, bytes.size / 2)
                out.flush()
            }
        }
        end.onCut()
        throw ProcessEnded("the process ended while it wrote $target (${end.what}): ${temporary.length()} bytes written")
    }

    override fun readWhole(file: File): ByteArray? {
        val bytes = super.readWhole(file) ?: return null
        StoredFormats.tileOf(context, file)?.let { (kind, key) -> world.storage.recordRead(kind, key, world.clock.s.nowMs()) }
        return bytes
    }

    override fun delete(file: File): Boolean {
        if (file.exists() && holdsSavedPlaces(file) && world.storage.takeRemovalFailure(StoredWord.SAVED_PLACES)) return false
        if (file.exists() && holdsTiles(file) && world.storage.takeRemovalFailure(StoredWord.BROWSED_TILES)) {
            val kept = firstTileFile(file)
            if (kept != null) {
                if (file.isDirectory) file.walkBottomUp().filter { it != kept && !isAncestor(it, kept) }.forEach { it.delete() }
                return false
            }
        }
        return super.delete(file)
    }

    /** Whether [file] is the database of saved places, one of its journal files, or a folder that holds it. */
    private fun holdsSavedPlaces(file: File): Boolean {
        val db = File(context.noBackupFilesDir, StoredFormats.PLACES_DB).absoluteFile
        val path = file.absolutePath
        return path == db.path || path.startsWith(db.path + "-") || isAncestor(file, db)
    }

    /** Whether [file] is a kept tile's file or a folder of kept tiles. */
    private fun holdsTiles(file: File): Boolean {
        val root = File(context.noBackupFilesDir, StoredFormats.TILES).absoluteFile
        return file.absolutePath.startsWith(root.path) || isAncestor(file, root)
    }

    private fun firstTileFile(file: File): File? = if (file.isFile) {
        file
    } else {
        file.walkTopDown().firstOrNull { it.isFile && StoredFormats.tileOf(context, it) != null }
    }

    private fun isAncestor(folder: File, file: File): Boolean = file.absolutePath.startsWith(folder.absolutePath + File.separator)

    /** The write that an armed end stopped (steps 61, 219): the process ends. */
    class ProcessEnded(message: String) : IOException(message)
}
