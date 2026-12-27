package com.sunshine.app

import android.database.sqlite.SQLiteDatabase
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import java.io.File
import java.io.RandomAccessFile
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith

/** The kept tiles, without gate and page. The iPhone has the same tests in `TileStoreTests.swift`. */
@RunWith(AndroidJUnit4::class)
class TileStoreTest {
    private val folder: File = InstrumentationRegistry.getInstrumentation().targetContext.noBackupFilesDir.resolve("tests")
    private val file = folder.resolve("tiles/map.db")

    @Before
    fun clear() {
        folder.deleteRecursively()
    }

    private fun tile(size: Int, content: Int = 7) = KeptTile(ByteArray(size) { content.toByte() }, 1234, "\"tag\"", "Sat, 26 Dec 2026 10:00:00 GMT")

    private fun connection() = SQLiteDatabase.openDatabase(file.path, null, SQLiteDatabase.OPEN_READWRITE)

    private fun TileStore.has(x: Int) = find(TileId(11, x, 1)) != null

    /** What the store takes on the phone. */
    private fun room() = folder.walk().filter { it.isFile }.sumOf { it.length() }

    /** KEEP-1 */
    @Test
    fun aTileIsThereAfterARestartAsItCame() {
        TileStore(file, 1000).keep(TileId(11, 1070, 721), tile(300))
        val kept = TileStore(file, 1000).find(TileId(11, 1070, 721))!!
        assertArrayEquals(tile(300).data, kept.data)
        assertEquals(listOf<Any?>(1234L, "\"tag\"", "Sat, 26 Dec 2026 10:00:00 GMT"), listOf(kept.freshUntil, kept.etag, kept.lastModified))
        for (other in listOf(TileId(10, 1070, 721), TileId(11, 721, 1070), TileId(11, 1070, 722))) {
            assertNull(TileStore(file, 1000).find(other))
        }
    }

    /** REG-1 */
    @Test
    fun aTileThatIsNotPublishedIsKeptAsSuch() {
        TileStore(file, 1000).keep(TileId(11, 1, 1), KeptTile(null, 1234, null, null))
        assertEquals(TileAnswer.NotPublished, TileStore(file, 1000).find(TileId(11, 1, 1))!!.answer(Origin.STORAGE))
    }

    @Test
    fun aNewTileReplacesTheOldOne() {
        val store = TileStore(file, 1000)
        store.keep(TileId(11, 1, 1), tile(600, content = 1))
        store.keep(TileId(11, 2, 1), tile(300))
        // It has room, because the old one goes.
        store.keep(TileId(11, 1, 1), tile(700, content = 2))
        assertArrayEquals(tile(700, content = 2).data, store.find(TileId(11, 1, 1))!!.data)
        assertTrue(store.has(2))
    }

    /** REG-7 */
    @Test
    fun theLeastRecentlyUsedTilesGoFirst() {
        var store = TileStore(file, 1000)
        for (x in 1..4) store.keep(TileId(11, x, 1), tile(250))
        assertTrue(store.has(1))
        store.keep(TileId(11, 5, 1), tile(250))
        // The first one was used again, so the second one went.
        assertEquals(listOf(true, false, true, true, true), (1..5).map { store.has(it) })
        // The order and the size outlive a restart.
        store.has(1)
        store = TileStore(file, 1000)
        store.keep(TileId(11, 6, 1), tile(500))
        assertEquals(listOf(true, false, false, false, true, true), (1..6).map { store.has(it) })
    }

    /** E02-REQ-19 */
    @Test
    fun aLowerLimitRemovesTheLeastRecentlyUsedTilesAtOnceAndGivesTheirRoomBack() {
        TileStore(file, 4_000_000).let { store -> for (x in 1..4) store.keep(TileId(11, x, 1), tile(1_000_000)) }
        val store = TileStore(file, 4_000_000)
        assertTrue(store.has(1))
        assertTrue("${room()}", room() > 4_000_000)
        store.limitBytes = 2_000_000
        assertEquals("There is no more to remove", false, store.shrink())
        assertTrue("${room()}", room() in 2_000_000..2_200_000)
        assertEquals(listOf(true, false, false, true), (1..4).map { store.has(it) })
        store.keep(TileId(11, 5, 1), tile(1_000_000))
        assertEquals(listOf(false, true, true), listOf(1, 4, 5).map { store.has(it) })
        // A higher one makes room for more.
        store.limitBytes = 3_000_000
        assertEquals(false, store.shrink())
        store.keep(TileId(11, 6, 1), tile(1_000_000))
        assertEquals(listOf(true, true, true), (4..6).map { store.has(it) })
    }

    /** E02-REQ-19, INV-3: a great many go in steps. */
    @Test
    fun aStepRemovesOnlySoManyTiles() {
        val store = TileStore(file, 1_000_000)
        for (x in 1..250) store.keep(TileId(11, x, 1), tile(10))
        store.limitBytes = 100
        assertEquals(listOf(true, true, false), List(3) { store.shrink() })
        assertEquals((241..250).toList(), (1..250).filter { store.has(it) })
    }

    /** E02-REQ-20 */
    @Test
    fun clearingRemovesAllTilesAndGivesTheirRoomBack() {
        val store = TileStore(file, 3_000_000)
        assertTrue("There is nothing yet", store.clear())
        for (x in 1..3) store.keep(TileId(11, x, 1), tile(1_000_000))
        assertTrue(store.clear())
        assertEquals(0, room())
        assertEquals(listOf(false, false, false), (1..3).map { store.has(it) })
        // They no longer count for the limit.
        for (x in 4..6) store.keep(TileId(11, x, 1), tile(1_000_000))
        assertEquals(listOf(true, true, true), (4..6).map { store.has(it) })
    }

    /** E02-REQ-20: a damaged store can be cleared like any other. */
    @Test
    fun clearingRemovesADamagedStore() {
        folder.resolve("tiles").mkdirs()
        file.writeBytes(ByteArray(50_000) { 0x55 })
        val store = TileStore(file, 1000)
        assertTrue(store.clear())
        assertEquals(0, room())
        store.keep(TileId(11, 1, 1), tile(300))
        assertTrue(store.has(1))
    }

    /** E02-REQ-21 */
    @Test
    fun clearingThatFailsSaysSoAndLeavesTheTiles() {
        val store = TileStore(file, 1000)
        store.keep(TileId(11, 1, 1), tile(300))
        val tiles = folder.resolve("tiles")
        assertTrue(tiles.setWritable(false))
        assertEquals(false, store.clear())
        assertTrue(tiles.setWritable(true))
        assertTrue(store.has(1))
        assertTrue(store.clear())
        assertEquals(false, store.has(1))
    }

    /** KEEP-2: a file that is damaged, or something else altogether, never stops the app. */
    @Test
    fun aDamagedStoreBeginsAnew() {
        val before = TileStore(file, 10_000_000)
        for (x in 1..100) before.keep(TileId(11, x, 1), tile(20_000))
        folder.walk().filter { it.name.endsWith("-wal") || it.name.endsWith("-shm") }.forEach { it.delete() }
        RandomAccessFile(file, "rw").use {
            it.seek(0)
            it.write(ByteArray(it.length().toInt().coerceAtLeast(50_000)) { 0x55 })
        }
        val store = TileStore(file, 10_000_000)
        store.find(TileId(11, 1, 1))
        store.keep(TileId(11, 1, 1), tile(300))
        assertNotNull(store.find(TileId(11, 1, 1)))
        assertNull(store.find(TileId(11, 2, 1)))
    }

    /** KEEP-2: SQLite finds damage in the middle of the file only when it comes there, such as while it removes tiles. */
    @Test
    fun damageInTheMiddleStopsNothing() {
        val before = TileStore(file, 10_000_000)
        for (x in 1..100) before.keep(TileId(11, x, 1), tile(20_000))
        connection().use { other -> other.rawQuery("PRAGMA wal_checkpoint(TRUNCATE)", null).use { it.moveToFirst() } }
        assertTrue(file.length() > 2_000_000)
        RandomAccessFile(file, "rw").use {
            it.seek(it.length() * 2 / 5)
            it.write(ByteArray((it.length() / 5).toInt()) { 0x55 })
        }
        val store = TileStore(file, 1_000_000)
        for (x in 101..160) store.keep(TileId(11, x, 1), tile(20_000))
        assertArrayEquals(tile(20_000).data, store.find(TileId(11, 160, 1))!!.data)
    }

    /** REG-1: when nothing can be written, as on a full phone, the kept tiles are still there. */
    @Test
    fun aTileIsFoundWhileNothingCanBeWritten() {
        val store = TileStore(file, 1000)
        store.keep(TileId(11, 1, 1), tile(300))
        connection().use {
            it.execSQL("BEGIN IMMEDIATE")
            store.keep(TileId(11, 2, 1), tile(300))
            assertEquals(listOf(true, false), (1..2).map { x -> store.has(x) })
            // Also for an app that starts now.
            assertTrue(TileStore(file, 1000).has(1))
            it.execSQL("ROLLBACK")
        }
        store.keep(TileId(11, 2, 1), tile(300))
        assertEquals(listOf(true, true), (1..2).map { store.has(it) })
    }

    /** REG-1: a tile that can't be stored is used without being kept, and nothing fails. */
    @Test
    fun aStoreThatCannotBeWrittenKeepsNothing() {
        folder.mkdirs()
        folder.resolve("tiles").writeText("a file in the place of the folder")
        val store = TileStore(file, 1000)
        store.keep(TileId(11, 1, 1), tile(300))
        assertNull(store.find(TileId(11, 1, 1)))
    }
}
