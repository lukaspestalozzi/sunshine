package sunshine.app.platform

import android.content.Context
import android.content.SharedPreferences
import android.database.sqlite.SQLiteDatabase
import java.io.File
import java.io.FileOutputStream
import java.io.IOException

/**
 * The app's storage (KEEP-1, KEEP-2, PRIVACY-3, ANDROID-3): internal storage, never the cache
 * for what is kept. [noBackupFiles] holds saved places, tiles and regions, which no backup or
 * device transfer holds; the settings' preferences follow the platform's backup. Reads and writes
 * of files and databases run on `Tasks.io`, never on the main thread; the settings are read once,
 * before the first frame (STATE-4).
 */
interface Storage {
    val files: File
    val noBackupFiles: File
    val cache: File

    fun preferences(name: String): SharedPreferences

    /** Opens or creates the database [name], in [noBackupFiles] when [noBackup]. The caller closes it. */
    fun database(name: String, noBackup: Boolean): SQLiteDatabase

    /**
     * Writes [bytes] to [target] whole or not at all (KEEP-2): into a temporary file beside it,
     * synced to the device, then renamed over [target]. A failure throws and leaves the old file
     * as it was, and no temporary file behind.
     */
    fun writeWhole(target: File, bytes: ByteArray)

    /** The file's bytes, or null when it does not exist or cannot be read. */
    fun readWhole(file: File): ByteArray?

    /** Deletes the file, or the folder with everything in it; true when nothing is left there. */
    fun delete(file: File): Boolean
}

/** The app's internal storage on the device. */
open class AndroidStorage(private val context: Context) : Storage {
    override val files: File get() = context.filesDir
    override val noBackupFiles: File get() = context.noBackupFilesDir
    override val cache: File get() = context.cacheDir

    override fun preferences(name: String): SharedPreferences = context.getSharedPreferences(name, Context.MODE_PRIVATE)

    override fun database(name: String, noBackup: Boolean): SQLiteDatabase {
        val file = if (noBackup) File(noBackupFiles, name) else context.getDatabasePath(name)
        file.parentFile?.mkdirs()
        return SQLiteDatabase.openOrCreateDatabase(file, null)
    }

    override fun writeWhole(target: File, bytes: ByteArray) {
        val folder = target.absoluteFile.parentFile ?: throw IOException("no folder for $target")
        if (!folder.isDirectory && !folder.mkdirs() && !folder.isDirectory) throw IOException("cannot create $folder")
        val temporary = File.createTempFile(".${target.name}.", ".partial", folder)
        var renamed = false
        try {
            FileOutputStream(temporary).use { out ->
                writeBytes(out, bytes)
                out.flush()
                out.fd.sync()
            }
            renamed = temporary.renameTo(target)
            if (!renamed) throw IOException("cannot rename $temporary to $target")
        } finally {
            if (!renamed) temporary.delete()
        }
    }

    /** Writes the bytes of [writeWhole] into the temporary file; a test may cut it short. */
    protected open fun writeBytes(out: FileOutputStream, bytes: ByteArray) {
        out.write(bytes)
    }

    override fun readWhole(file: File): ByteArray? = try {
        if (file.isFile) file.readBytes() else null
    } catch (_: IOException) {
        null
    }

    override fun delete(file: File): Boolean {
        if (!file.exists()) return true
        file.deleteRecursively()
        return !file.exists()
    }
}
