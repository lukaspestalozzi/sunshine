package com.sunshine.app

import android.database.sqlite.SQLiteDatabase
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import java.io.File
import java.io.RandomAccessFile
import java.util.Optional
import java.util.concurrent.CompletableFuture
import java.util.concurrent.TimeUnit
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith

/** What the phone keeps of the searches, without the page. The iPhone has the same tests in `ShelvesTests.swift`. */
@RunWith(AndroidJUnit4::class)
class ShelvesTest {
    private val folder: File = InstrumentationRegistry.getInstrumentation().targetContext.noBackupFilesDir.resolve("tests")
    private val file = folder.resolve("searches/searches.db")

    @Before
    fun clear() {
        folder.deleteRecursively()
    }

    private fun Shelves.has(shelf: Shelf): List<String> {
        val texts = CompletableFuture<List<String>>()
        all(shelf, texts::complete)
        return texts.get(120, TimeUnit.SECONDS)
    }

    private fun Shelves.text(shelf: Shelf, key: String): String? {
        val text = CompletableFuture<Optional<String>>()
        get(shelf, key) { text.complete(Optional.ofNullable(it)) }
        return text.get(120, TimeUnit.SECONDS).orElse(null)
    }

    private fun Shelves.isCleared(): Boolean {
        val isDone = CompletableFuture<Boolean>()
        clear(isDone::complete)
        return isDone.get(120, TimeUnit.SECONDS)
    }

    /** E05-REQ-30, KEEP-1 */
    @Test
    fun textsAreThereAfterARestartInTheirOrder() {
        Shelves(file).run {
            put(Shelf.PLACES, 10, listOf("b" to "Zürich", "a" to "Genève \uD83C\uDFD4"))
            put(Shelf.ANSWERS, 10, listOf("a" to "[]"))
            assertEquals(listOf("Zürich", "Genève \uD83C\uDFD4"), has(Shelf.PLACES))
        }
        Shelves(file).run {
            assertEquals(listOf("Zürich", "Genève \uD83C\uDFD4"), has(Shelf.PLACES))
            assertEquals(listOf("Zürich", "[]", null), listOf(text(Shelf.PLACES, "b"), text(Shelf.ANSWERS, "a"), text(Shelf.RECENT, "a")))
            assertEquals(emptyList<String>(), has(Shelf.RECENT))
        }
    }

    /** E05-REQ-24, E05-REQ-26 */
    @Test
    fun aTextReplacesTheOneWithItsKeyAndTheOldestGoFirst() {
        val shelves = Shelves(file)
        shelves.put(Shelf.RECENT, 3, listOf("a" to "1", "b" to "2", "c" to "3"))
        shelves.put(Shelf.RECENT, 3, listOf("a" to "4"))
        assertEquals(listOf("2", "3", "4"), shelves.has(Shelf.RECENT))
        shelves.put(Shelf.RECENT, 3, listOf("d" to "5", "c" to "6"))
        assertEquals(listOf("4", "5", "6"), shelves.has(Shelf.RECENT))
    }

    /** E05-REQ-26 */
    @Test
    fun atMost20000PlacesAndAnswersStay() {
        val shelves = Shelves(file)
        for (shelf in listOf(Shelf.PLACES, Shelf.ANSWERS)) {
            shelves.put(shelf, 20_000, List(20_000) { "$it" to "text $it" })
            shelves.put(shelf, 20_000, listOf("new" to "text"))
            val texts = shelves.has(shelf)
            assertEquals(listOf<Any>(20_000, "text 1", "text"), listOf(texts.size, texts.first(), texts.last()))
        }
    }

    /** E05-REQ-33 */
    @Test
    fun clearingRemovesEverythingWithItsFile() {
        val shelves = Shelves(file)
        assertEquals("There is nothing yet", true, shelves.isCleared())
        for (shelf in Shelf.entries) shelves.put(shelf, 10, listOf("a" to "1"))
        assertEquals(true, shelves.isCleared())
        assertEquals(0, folder.walk().filter { it.isFile }.count())
        for (shelf in Shelf.entries) assertEquals(emptyList<String>(), shelves.has(shelf))
        shelves.put(Shelf.PLACES, 10, listOf("a" to "2"))
        assertEquals(listOf("2"), shelves.has(Shelf.PLACES))
    }

    /** E05-REQ-33 */
    @Test
    fun clearingThatFailsSaysSoAndLeavesEverything() {
        val shelves = Shelves(file)
        shelves.put(Shelf.PLACES, 10, listOf("a" to "1"))
        assertEquals(listOf("1"), shelves.has(Shelf.PLACES))
        val searches = folder.resolve("searches")
        assertEquals(true, searches.setWritable(false))
        assertEquals(false, shelves.isCleared())
        assertEquals(true, searches.setWritable(true))
        assertEquals(listOf("1"), shelves.has(Shelf.PLACES))
        assertEquals(true, shelves.isCleared())
    }

    /** E05-REQ-30, KEEP-2 */
    @Test
    fun aDamagedFileBeginsAnew() {
        folder.resolve("searches").mkdirs()
        file.writeBytes(ByteArray(50_000) { 0x55 })
        val shelves = Shelves(file)
        shelves.has(Shelf.PLACES)
        shelves.put(Shelf.PLACES, 10, listOf("a" to "1"))
        assertEquals(listOf("1"), shelves.has(Shelf.PLACES))
    }

    /** E05-REQ-30, KEEP-2: SQLite finds damage in the middle of the file only when it comes there. */
    @Test
    fun damageInTheMiddleStopsNothing() {
        val rows = List(2_000) { "$it" to "text $it ".repeat(100) }
        Shelves(file).run {
            put(Shelf.PLACES, 20_000, rows)
            assertEquals(2_000, has(Shelf.PLACES).size)
        }
        SQLiteDatabase.openDatabase(file.path, null, SQLiteDatabase.OPEN_READWRITE).use { other ->
            other.rawQuery("PRAGMA wal_checkpoint(TRUNCATE)", null).use { it.moveToFirst() }
        }
        assertTrue("${file.length()}", file.length() > 1_000_000)
        RandomAccessFile(file, "rw").use {
            it.seek(it.length() / 5)
            it.write(ByteArray((it.length() * 3 / 5).toInt()) { 0x55 })
        }
        val shelves = Shelves(file)
        shelves.put(Shelf.PLACES, 20_000, rows)
        shelves.put(Shelf.PLACES, 20_000, rows.take(10))
        assertEquals(rows[9].second, shelves.has(Shelf.PLACES).last())
    }

    /** E05-REQ-30 */
    @Test
    fun aStorageThatCannotBeWrittenKeepsNothing() {
        folder.mkdirs()
        folder.resolve("searches").writeText("a file in the place of the folder")
        val shelves = Shelves(file)
        shelves.put(Shelf.PLACES, 10, listOf("a" to "1"))
        assertEquals(emptyList<String>(), shelves.has(Shelf.PLACES))
        assertEquals(null, shelves.text(Shelf.PLACES, "a"))
    }
}
