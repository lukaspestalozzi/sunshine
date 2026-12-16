package sunshine.app.platform

import android.content.Context
import androidx.test.core.app.ApplicationProvider
import java.io.File
import java.io.FileOutputStream
import java.io.IOException
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

@RunWith(RobolectricTestRunner::class)
class AndroidStorageTest {
    private val context: Context = ApplicationProvider.getApplicationContext()
    private val storage = AndroidStorage(context)

    private fun leftovers(folder: File) = folder.listFiles()!!.filter { it.name.endsWith(".partial") }

    @Test
    fun theFoldersAreTheAppsInternalStorage() {
        assertEquals(context.filesDir, storage.files)
        assertEquals(context.noBackupFilesDir, storage.noBackupFiles)
        assertEquals(context.cacheDir, storage.cache)
    }

    @Test
    fun writeWholeReplacesTheFileAndLeavesNothingElse() {
        val target = File(storage.noBackupFiles, "tiles/elevation/12/2137/1445")
        storage.writeWhole(target, byteArrayOf(1, 2, 3))
        assertArrayEquals(byteArrayOf(1, 2, 3), storage.readWhole(target))
        storage.writeWhole(target, byteArrayOf(4, 5))
        assertArrayEquals(byteArrayOf(4, 5), storage.readWhole(target))
        assertEquals(listOf(target.name), target.parentFile!!.list()!!.toList())
    }

    @Test
    fun aWriteThatFailsHalfWayLeavesTheOldFile() {
        val cut =
            object : AndroidStorage(context) {
                override fun writeBytes(out: FileOutputStream, bytes: ByteArray) {
                    out.write(bytes, 0, bytes.size / 2)
                    throw IOException("the device is full")
                }
            }
        val target = File(storage.noBackupFiles, "tiles/map/12/2137/1445")
        storage.writeWhole(target, "old tile".toByteArray())
        try {
            cut.writeWhole(target, "a new tile, longer".toByteArray())
            fail("the write should have failed")
        } catch (e: IOException) {
            assertEquals("the device is full", e.message)
        }
        assertEquals("old tile", String(storage.readWhole(target)!!))
        assertEquals(emptyList<File>(), leftovers(target.parentFile!!))
    }

    @Test
    fun aRenameThatFailsLeavesTheOldContent() {
        // A folder where the file should go cannot be replaced by a file.
        val target = File(storage.noBackupFiles, "busy")
        File(target, "inside").apply {
            parentFile!!.mkdirs()
            writeText("kept")
        }
        try {
            storage.writeWhole(target, byteArrayOf(9))
            fail("the write should have failed")
        } catch (_: IOException) {
        }
        assertEquals("kept", File(target, "inside").readText())
        assertEquals(emptyList<File>(), leftovers(storage.noBackupFiles))
    }

    @Test
    fun readWholeGivesNullForWhatIsNotThere() {
        assertNull(storage.readWhole(File(storage.files, "missing")))
        assertNull(storage.readWhole(storage.files))
    }

    @Test
    fun deleteRemovesFilesAndFolders() {
        val folder = File(storage.noBackupFiles, "tiles")
        storage.writeWhole(File(folder, "a/b/c"), byteArrayOf(1))
        storage.writeWhole(File(folder, "d"), byteArrayOf(2))
        assertTrue(storage.delete(folder))
        assertFalse(folder.exists())
        assertTrue(storage.delete(folder))
    }

    @Test
    fun aDatabaseWithoutBackupLivesInNoBackupFiles() {
        val kept = storage.database("places.db", noBackup = true)
        try {
            assertEquals(File(storage.noBackupFiles, "places.db").path, kept.path)
            kept.execSQL("CREATE TABLE place (key TEXT PRIMARY KEY)")
            kept.execSQL("INSERT INTO place VALUES ('interlaken')")
        } finally {
            kept.close()
        }
        val again = storage.database("places.db", noBackup = true)
        try {
            again.rawQuery("SELECT COUNT(*) FROM place", null).use {
                it.moveToFirst()
                assertEquals(1, it.getInt(0))
            }
        } finally {
            again.close()
        }
        val backedUp = storage.database("other.db", noBackup = false)
        try {
            assertEquals(context.getDatabasePath("other.db").path, backedUp.path)
        } finally {
            backedUp.close()
        }
    }

    @Test
    fun thePreferencesAreTheAppsOwn() {
        storage.preferences("settings").edit().putString("coordinates", "lv95").commit()
        assertEquals("lv95", context.getSharedPreferences("settings", Context.MODE_PRIVATE).getString("coordinates", null))
    }
}
