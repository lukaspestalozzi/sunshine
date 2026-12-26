package com.sunshine.app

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

    private fun TileStore.has(x: Int) = find(TileId(11, x, 1)) != null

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
        assertEquals(TileAnswer.NotPublished, TileStore(file, 1000).find(TileId(11, 1, 1))!!.answer)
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
