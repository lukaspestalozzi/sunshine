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
        assertEquals("There is no more to remove", Step.DONE, store.shrink())
        assertTrue("${room()}", room() in 2_000_000..2_200_000)
        assertEquals(listOf(true, false, false, true), (1..4).map { store.has(it) })
        store.keep(TileId(11, 5, 1), tile(1_000_000))
        assertEquals(listOf(false, true, true), listOf(1, 4, 5).map { store.has(it) })
        // A higher one makes room for more.
        store.limitBytes = 3_000_000
        assertEquals(Step.DONE, store.shrink())
        store.keep(TileId(11, 6, 1), tile(1_000_000))
        assertEquals(listOf(true, true, true), (4..6).map { store.has(it) })
    }

    /** E02-REQ-19, INV-3: a great many go in steps. */
    @Test
    fun aStepRemovesOnlySoManyTiles() {
        val store = TileStore(file, 1_000_000)
        for (x in 1..250) store.keep(TileId(11, x, 1), tile(10))
        store.limitBytes = 100
        assertEquals(listOf(Step.MORE, Step.MORE, Step.DONE), List(3) { store.shrink() })
        assertEquals((241..250).toList(), (1..250).filter { store.has(it) })
    }

    /** E02-REQ-20 */
    @Test
    fun clearingRemovesAllTilesAndGivesTheirRoomBack() {
        val store = TileStore(file, 3_000_000)
        assertEquals("There is nothing yet", Step.DONE, store.clear())
        for (x in 1..3) store.keep(TileId(11, x, 1), tile(1_000_000))
        assertEquals(Step.DONE, store.clear())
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
        assertEquals(Step.DONE, store.clear())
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
        assertEquals(Step.FAILED, store.clear())
        assertTrue(tiles.setWritable(true))
        assertTrue(store.has(1))
        assertEquals(Step.DONE, store.clear())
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

    private fun region(id: Long, xs: IntRange) = RegionTiles(id, listOf(TileRange(11, xs.first, 1, xs.last, 1)))

    /** What the store has of a column with one tile. */
    private fun TileStore.claim(x: Int) = claim(TileRange(11, x, 1, x, 1))!!

    /** E07-REQ-10, E07-REQ-26: the limit counts only what no region needs, and removes nothing else. */
    @Test
    fun theTilesOfARegionStayBeyondTheLimit() {
        var store = TileStore(file, 1000)
        store.keep(TileId(11, 1, 1), tile(400))
        store.keep(TileId(11, 9, 1), tile(400))
        store.need(listOf(region(7, 1..4)))
        assertEquals("What is there already counts", mapOf(7L to 1), store.counts)
        for (x in 1..4) if (store.claim(x).missing.isNotEmpty()) store.keep(TileId(11, x, 1), tile(400))
        assertEquals(mapOf(7L to 4), store.counts)
        // One of them is used, and one is renewed.
        assertEquals(listOf(true, false), listOf(1, 9).map { store.find(TileId(11, it, 1))!!.isOfRegion })
        store.keep(TileId(11, 2, 1), tile(500, content = 8))
        for (x in 10..19) store.keep(TileId(11, x, 1), tile(400))
        assertEquals(listOf(1, 2, 3, 4, 18, 19), (1..19).filter { store.has(it) })
        assertEquals(3 * 400L + 500 + 2 * 400, store.bytes)
        // Also after a restart, before the store hears of the regions, and with a lower limit.
        store = TileStore(file, 1000)
        store.keep(TileId(11, 20, 1), tile(900))
        store.limitBytes = 0
        assertEquals(Step.DONE, store.shrink())
        assertEquals(listOf(1, 2, 3, 4), (1..20).filter { store.has(it) })
        assertEquals(1700L, store.bytes)
    }

    /** E07-REQ-11, E07-REQ-14 */
    @Test
    fun aColumnSaysWhatIsMissingAndHowLargeTheRestIs() {
        val store = TileStore(file, 10_000)
        store.need(listOf(RegionTiles(1, listOf(TileRange(12, 5, 10, 6, 14)))))
        for (y in listOf(9, 11, 12, 15)) store.keep(TileId(12, 5, y), tile(100 + y))
        store.keep(TileId(12, 5, 14), KeptTile(null, 1234, null, null))
        val column = store.claim(TileRange(12, 5, 10, 5, 14))!!
        assertEquals(listOf(TileId(12, 5, 10), TileId(12, 5, 13)), column.missing)
        assertEquals(223L, column.bytes)
        assertEquals("One that isn't published counts as done", mapOf(1L to 3), store.counts)
    }

    /** E07-REQ-15: what another region needs stays, and the rest counts for the limit like all others. */
    @Test
    fun aDeletedRegionReleasesOnlyItsOwnTiles() {
        val store = TileStore(file, 1000)
        val (first, second) = region(1, 1..4) to region(2, 3..6)
        store.need(listOf(first, second))
        for (x in 1..6) store.keep(TileId(11, x, 1), tile(400))
        store.need(listOf(second))
        for (column in first.ranges.single().columns) assertTrue(store.release(column))
        assertEquals("Each was found", (1..6).toList(), (1..6).filter { store.has(it) })
        assertEquals(listOf(3, 4, 5, 6), (1..6).filter { store.find(TileId(11, it, 1))!!.isOfRegion })
        store.keep(TileId(11, 10, 1), tile(400))
        assertEquals(listOf(2, 3, 4, 5, 6, 10), (1..10).filter { store.has(it) })
        // Once more, as after a start in the middle of it: nothing changes.
        for (column in first.ranges.single().columns) assertTrue(store.release(column))
        assertEquals(2400L, store.bytes)
    }

    /** E07-REQ-26: what a region has left behind that is no longer in the list counts for the limit like all others. */
    @Test
    fun theTilesOfALostRegionAreReleased() {
        val (lost, known) = region(1, 1..250) to region(2, 201..260)
        TileStore(file, 1000).let { store ->
            store.need(listOf(lost, known))
            for (x in 1..260) store.keep(TileId(11, x, 1), tile(10))
        }
        val store = TileStore(file, 1000)
        store.keep(TileId(11, 300, 1), tile(10))
        store.need(listOf(known))
        assertEquals(listOf(Step.MORE, Step.MORE, Step.DONE), List(3) { store.releaseStrays() })
        assertEquals((201..260).toList(), (1..260).filter { store.find(TileId(11, it, 1))!!.isOfRegion })
        assertEquals(2610L, store.bytes)
        while (store.shrink() == Step.MORE) {}
        assertEquals("100 browsed ones and the region", 1600L, store.bytes)
        assertEquals(mapOf(2L to 60), store.counts)
    }

    /** E07-REQ-27 */
    @Test
    fun clearingLeavesTheRegionsAsTheyAre() {
        val store = TileStore(file, 10_000_000)
        store.need(listOf(region(1, 1..3)))
        for (x in 1..250) store.keep(TileId(11, x, 1), tile(10_000))
        store.keep(TileId(11, 251, 1), KeptTile(null, 1234, null, null))
        val steps = generateSequence { store.clear() }.takeWhile { it == Step.MORE }.count()
        assertTrue("$steps", steps in 2..3)
        assertEquals(listOf(1, 2, 3), (1..251).filter { store.has(it) })
        assertEquals(30_000L, store.bytes)
        assertEquals(mapOf(1L to 3), store.counts)
        assertTrue("${room()}", room() < 200_000)
    }

    /** E07-REQ-27: a phone on which nothing can be written says so. */
    @Test
    fun clearingBesideARegionSaysWhenItFails() {
        val store = TileStore(file, 10_000)
        store.need(listOf(region(1, 1..1)))
        for (x in 1..2) store.keep(TileId(11, x, 1), tile(300))
        connection().use {
            it.execSQL("BEGIN IMMEDIATE")
            assertEquals(Step.FAILED, store.clear())
            assertNull(store.claim(TileRange(11, 2, 1, 2, 1)))
            assertEquals(false, store.release(TileRange(11, 1, 1, 1, 1)))
            it.execSQL("ROLLBACK")
        }
        assertEquals(Step.DONE, store.clear())
        assertEquals(listOf(1), (1..2).filter { store.has(it) })
    }

    /** E07-REQ-29: what 0.13 has stored, whose uses were counted from 1. */
    @Test
    fun theTilesOfAnEarlierVersionAreThere() {
        TileStore(file, 10_000).let { store -> for (x in 1..4) store.keep(TileId(11, x, 1), tile(400)) }
        connection().use { it.execSQL("UPDATE tile SET used = 5 - x") }
        val store = TileStore(file, 1600)
        store.need(listOf(region(1, 4..4)))
        assertEquals(1600L, store.bytes)
        assertEquals(400L, store.claim(4).bytes)
        // The fourth one was the least recently used, but now a region needs it.
        for (x in 5..6) store.keep(TileId(11, x, 1), tile(400))
        assertEquals(listOf(1, 2, 4, 5, 6), (1..6).filter { store.has(it) })
    }

    /** E07-REQ-28: a store that is damaged begins anew, and its regions are empty. */
    @Test
    fun aDamagedStoreHasNothingOfARegion() {
        TileStore(file, 10_000).let { store ->
            store.need(listOf(region(1, 1..3)))
            for (x in 1..3) store.keep(TileId(11, x, 1), tile(400))
        }
        folder.walk().filter { it.name.endsWith("-wal") || it.name.endsWith("-shm") }.forEach { it.delete() }
        file.writeBytes(ByteArray(50_000) { 0x55 })
        var opened = 0
        val store = TileStore(file, 10_000) { opened++ }
        store.need(listOf(region(1, 1..3)))
        store.need(listOf(region(1, 1..3)))
        assertEquals(mapOf(1L to 0) to 1, store.counts to opened)
        assertEquals(1, store.claim(2).missing.size)
    }
}
