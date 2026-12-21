package sunshine.harness.app

import android.content.Context
import java.io.File
import java.io.FileOutputStream
import java.io.IOException
import sunshine.app.platform.AndroidStorage
import sunshine.harness.geo.TileKeyH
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
class FaultyStorage(private val context: Context, private val view: StorageView) : AndroidStorage(context) {
    /**
     * Step 61's cut was reached (the product owner, 2026-12-21): the process ended on the writing
     * thread, so no code of the app runs after it. Where the process cannot end on that thread (the
     * JVM, the in-process runner, the loopback), the self-test's stub reads this and does nothing
     * more. Step 219's power loss does not set it until the product owner decides its self-test.
     */
    @Volatile var cut: Boolean = false
        private set

    override fun writeWhole(target: File, bytes: ByteArray) {
        if (view.full()) throw IOException("ENOSPC (No space left on device): $target (the storage is full)")
        val end = view.takeEnd(target) ?: return super.writeWhole(target, bytes)
        val folder = target.absoluteFile.parentFile ?: throw IOException("no folder for $target")
        if (!folder.isDirectory) folder.mkdirs()
        val temporary = File.createTempFile(".${target.name}.", ".partial", folder)
        FileOutputStream(temporary).use { out ->
            if (!end.powerLoss) {
                out.write(bytes, 0, bytes.size / 2)
                out.flush()
            }
        }
        if (!end.powerLoss) cut = true
        end.onCut()
        throw ProcessEnded("the process ended while it wrote $target (${end.what}): ${temporary.length()} bytes written")
    }

    override fun readWhole(file: File): ByteArray? {
        val bytes = super.readWhole(file) ?: return null
        StoredFormats.tileOf(context, file)?.let { (kind, key) -> view.recordRead(kind, key) }
        return bytes
    }

    override fun delete(file: File): Boolean {
        if (file.exists() && holdsSavedPlaces(file) && view.takeRemovalFailure(StoredWord.SAVED_PLACES)) return false
        if (file.exists() && holdsTiles(file) && view.takeRemovalFailure(StoredWord.BROWSED_TILES)) {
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

/**
 * The world's storage conditions as the app's storage reads them (change emulator-driver, R8): in
 * one process the world's own ([WorldStorageView]); across processes calls of the world.
 */
interface StorageView {
    /** True while the storage is full (step 38). */
    fun full(): Boolean

    /** The armed end that a write of [target] fires, which this call takes, or null. */
    fun takeEnd(target: File): StorageEnd?

    /** Records a read of the kept tile [key] of [kind] at the app's S (step 248). */
    fun recordRead(kind: String, key: TileKeyH)

    /** True once after the world armed a failing removal of [what] (step 41). */
    fun takeRemovalFailure(what: StoredWord): Boolean
}

/** An armed end as a write takes it: what it names, whether it is a power loss, and its action (steps 61, 219). */
class StorageEnd(val what: String, val powerLoss: Boolean, val onCut: () -> Unit)

/** The [StorageView] of the world in the same process. */
class WorldStorageView(private val world: World) : StorageView {
    override fun full(): Boolean = world.storage.condition == StorageCondition.FULL

    override fun takeEnd(target: File): StorageEnd? = world.storage.takeEnd(target)?.let { StorageEnd(it.what, it.powerLoss, it.onCut) }

    override fun recordRead(kind: String, key: TileKeyH) = world.storage.recordRead(kind, key, world.clock.s.nowMs())

    override fun takeRemovalFailure(what: StoredWord): Boolean = world.storage.takeRemovalFailure(what)
}
