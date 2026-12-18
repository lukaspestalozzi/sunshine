package sunshine.app.data

import android.content.Context
import android.database.sqlite.SQLiteDatabase
import android.database.sqlite.SQLiteException
import androidx.test.core.app.ApplicationProvider
import java.io.File
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import sunshine.app.platform.AndroidStorage
import sunshine.core.Bounds
import sunshine.core.LatLon
import sunshine.core.TileKey
import sunshine.core.ViewArea
import sunshine.core.regionElevationTiles
import sunshine.core.regionMapTiles
import sunshine.core.viewBounds

/**
 * The regions' records and tile lists (REG-3 to REG-6) on the app's real storage under Robolectric,
 * in the layout of the harness's `StoredFormats`, with their claims in the kept tiles (REG-7).
 */
@RunWith(RobolectricTestRunner::class)
class RegionsTest {
    private val context: Context = ApplicationProvider.getApplicationContext()
    private val clock = FakeClock()
    private val closing = ArrayList<AppService>()

    /** Interlaken at map zoom 17 on the default screen of 400 × 850 pt. */
    private val interlaken = ViewArea(LatLon(46.6863, 7.8632), 17.0, 400.0, 850.0)
    private val lauterbrunnen = ViewArea(LatLon(46.5935, 7.9091), 17.0, 400.0, 850.0)

    private inner class Started(storage: AndroidStorage = AndroidStorage(context)) {
        val platform = NetPlatform(clock = clock, storageOrNull = storage)
        val tiles: TileStore = TileStore(platform) { regions.doneTiles() }.also { closing.add(it) }
        val regions: Regions = Regions(platform, tiles).also { closing.add(it) }
    }

    @After
    fun close() {
        closing.forEach { it.close() }
    }

    private fun dbFile() = File(context.noBackupFilesDir, "regions.db")

    private fun <T> readDb(block: (SQLiteDatabase) -> T): T =
        SQLiteDatabase.openDatabase(dbFile().path, null, SQLiteDatabase.OPEN_READONLY).use(block)

    @Test
    fun anAddedRegionIsARowAndItsTilesInTheLayoutOfStoredFormats() {
        val s = Started()
        val added = s.regions.add(interlaken, clock.now)!!
        val bounds = viewBounds(interlaken)
        val maps = regionMapTiles(bounds).toList()
        val elevations = regionElevationTiles(bounds).toList()

        assertEquals(1L, added.id)
        assertEquals(maps.size + elevations.size, added.tilesTotal)
        assertEquals(0, added.tilesDone)
        assertEquals(0L, added.bytes)
        assertNull(added.completedMs)
        assertEquals(bounds, added.bounds)
        readDb { db ->
            assertEquals(1, db.version)
            db.rawQuery(
                "SELECT center_lat, center_lon, zoom, width_pt, height_pt, south, west, north, east, added_ms, tiles_total, " +
                    "tiles_done, bytes, completed_ms FROM region WHERE id = 1",
                null
            ).use { c ->
                assertTrue(c.moveToFirst())
                assertEquals(46.6863, c.getDouble(0), 0.0)
                assertEquals(7.8632, c.getDouble(1), 0.0)
                assertEquals(17.0, c.getDouble(2), 0.0)
                assertEquals(400.0, c.getDouble(3), 0.0)
                assertEquals(850.0, c.getDouble(4), 0.0)
                assertEquals(bounds, Bounds(c.getDouble(5), c.getDouble(6), c.getDouble(7), c.getDouble(8)))
                assertEquals(clock.now, c.getLong(9))
                assertEquals(maps.size + elevations.size, c.getInt(10))
                assertEquals(0, c.getInt(11))
                assertEquals(0L, c.getLong(12))
                assertTrue(c.isNull(13))
            }
            val rows = ArrayList<String>()
            db.rawQuery("SELECT position, kind, z, x, y, done FROM region_tile WHERE region_id = 1 ORDER BY position", null).use { c ->
                while (c.moveToNext()) {
                    assertEquals(rows.size, c.getInt(0))
                    assertEquals(0, c.getInt(5))
                    rows.add("${c.getString(1)} ${c.getInt(2)}/${c.getInt(3)}/${c.getInt(4)}")
                }
            }
            val expected = maps.map { "map ${it.z}/${it.x}/${it.y}" } + elevations.map { "elevation ${it.z}/${it.x}/${it.y}" }
            assertEquals("map tiles first, then elevation tiles, in package 16's order (REG-4)", expected, rows)
        }
        val listed = s.regions.tiles(1)
        assertEquals(maps.size + elevations.size, listed.size)
        assertEquals(RegionTile(0, TileKind.MAP, maps[0], false), listed[0])
        assertEquals(RegionTile(maps.size, TileKind.ELEVATION, elevations[0], false), listed[maps.size])
    }

    @Test
    fun aTilesIndexBuiltAgainGetsTheClaimsOfTheRegionsDoneTilesBack() {
        val s = Started()
        val region = s.regions.add(interlaken, clock.now)!!
        val (done, notDone) = s.regions.tiles(region.id).take(2)
        for (t in listOf(done, notDone)) {
            s.tiles.write(t.kind, t.key, Outcome.Answer(200, emptyMap(), ByteArray(5)), clock.now, claimBy = region.id)
        }
        assertTrue(s.regions.markDone(region.id, done.position, 5))
        s.tiles.close()
        s.regions.close()
        for (suffix in listOf("", "-journal", "-wal", "-shm")) File(context.noBackupFilesDir, "tiles.db$suffix").delete()

        val next = Started()
        assertEquals(listOf(RegionClaim(region.id, done.kind, done.key)), next.regions.doneTiles())
        next.tiles.trim(0)
        assertTrue(next.tiles.claimed(done.kind, done.key))
        assertNotNull(next.tiles.read(done.kind, done.key))
        // A tile not yet done is claimed again when the download comes to it.
        assertNull(next.tiles.read(notDone.kind, notDone.key))
    }

    @Test
    fun idsGrowAndTheListShowsTheNewestFirst() {
        val s = Started()
        s.regions.add(interlaken, clock.now)
        clock.advance(1_000)
        s.regions.add(lauterbrunnen, clock.now)
        val all = s.regions.all()
        assertEquals(listOf(2L, 1L), all.map { it.id })
        assertEquals(lauterbrunnen, all[0].area)
        assertEquals(interlaken, all[1].area)
        assertEquals(interlaken, s.regions.region(1)!!.area)
        assertNull(s.regions.region(3))
    }

    @Test
    fun theIdOfARemovedRegionIsNeverGivenAgain() {
        val s = Started()
        s.regions.add(interlaken, clock.now)
        val newest = s.regions.add(lauterbrunnen, clock.now)!!
        assertTrue(s.regions.remove(newest.id))
        val next = s.regions.add(lauterbrunnen, clock.now)!!
        assertEquals("the id after the newest region was removed is a new one", 3L, next.id)
        assertFalse("a late answer for the removed region counts for no other", s.regions.markDone(newest.id, 0, 700))
        assertEquals(0, s.regions.region(next.id)!!.tilesDone)

        assertTrue(s.regions.remove(next.id))
        s.regions.close()
        val again = Started()
        assertEquals("also after the graph is rebuilt", 4L, again.regions.add(interlaken, clock.now)!!.id)
    }

    @Test
    fun aRegionWrittenAsTheHarnessWritesItIsRead() {
        val s = Started()
        s.regions.all()
        SQLiteDatabase.openDatabase(dbFile().path, null, SQLiteDatabase.OPEN_READWRITE).use { db ->
            db.execSQL(
                "INSERT INTO region VALUES (5, 46.6863, 7.8632, 17.0, 400.0, 850.0, 46.68, 7.86, 46.69, 7.87, 1000, 4, 2, 2048, NULL)"
            )
            db.execSQL("INSERT INTO region_tile VALUES (5, 0, 'map', 17, 68398, 46268, 1)")
            db.execSQL("INSERT INTO region_tile VALUES (5, 1, 'map', 17, 68399, 46268, 1)")
            db.execSQL("INSERT INTO region_tile VALUES (5, 2, 'elevation', 14, 8549, 5783, 0)")
            db.execSQL("INSERT INTO region_tile VALUES (5, 3, 'elevation', 13, 4274, 2891, 0)")
        }
        val region = s.regions.region(5)!!
        assertEquals(Region(5, interlaken, Bounds(46.68, 7.86, 46.69, 7.87), 1000, 4, 2, 2048, null), region)
        assertEquals(50, region.percent)
        assertEquals(
            listOf(
                RegionTile(0, TileKind.MAP, TileKey(17, 68398, 46268), true),
                RegionTile(1, TileKind.MAP, TileKey(17, 68399, 46268), true),
                RegionTile(2, TileKind.ELEVATION, TileKey(14, 8549, 5783), false),
                RegionTile(3, TileKind.ELEVATION, TileKey(13, 4274, 2891), false)
            ),
            s.regions.tiles(5)
        )
        assertEquals("the next region takes the next id", 6L, s.regions.add(lauterbrunnen, clock.now)!!.id)
    }

    @Test
    fun aTileCountsOnceWithItsBytes() {
        val s = Started()
        val region = s.regions.add(interlaken, clock.now)!!
        assertTrue(s.regions.markDone(region.id, 0, 1500))
        assertFalse("a tile already done changes nothing", s.regions.markDone(region.id, 0, 1500))
        assertTrue("a tile that is not published counts with 0 bytes", s.regions.markDone(region.id, 1, 0))
        val now = s.regions.region(region.id)!!
        assertEquals(2, now.tilesDone)
        assertEquals(1500L, now.bytes)
        assertNull(now.completedMs)
        assertEquals(listOf(true, true, false), s.regions.tiles(region.id).take(3).map { it.done })
    }

    @Test
    fun aRegionCompletesOnceAndKeepsItsDate() {
        val s = Started()
        val region = s.regions.add(interlaken, clock.now)!!
        assertTrue(s.regions.complete(region.id, 5_000))
        s.regions.complete(region.id, 9_000)
        assertEquals(5_000L, s.regions.region(region.id)!!.completedMs)
        assertTrue(s.regions.region(region.id)!!.complete)
    }

    @Test
    fun theProgressIsRoundedDownAndReads100OnlyWhenComplete() {
        fun region(total: Int, done: Int, completed: Long? = null) =
            Region(1, interlaken, viewBounds(interlaken), 0, total, done, 0, completed)
        assertEquals(0, region(230, 0).percent)
        assertEquals(40, region(230, 92).percent)
        assertEquals("rounded down", 39, region(230, 91).percent)
        assertEquals("a region that lacks one tile reads 99 % (REG-5)", 99, region(230, 229).percent)
        assertEquals("all tiles done but not yet complete still reads 99 %", 99, region(230, 230).percent)
        assertEquals(100, region(230, 230, completed = 1).percent)
        assertEquals(0, region(0, 0).percent)
        assertFalse(region(230, 230).complete)
    }

    @Test
    fun removingARegionDropsItsRowsAndReleasesItsClaims() {
        val s = Started()
        val first = s.regions.add(interlaken, clock.now)!!
        val second = s.regions.add(interlaken, clock.now)!!
        val key = TileKey(17, 68398, 46268)
        val other = TileKey(17, 68399, 46268)
        assertTrue(s.tiles.write(TileKind.MAP, key, Outcome.Answer(200, emptyMap(), ByteArray(10)), clock.now, claimBy = first.id))
        assertTrue(s.tiles.write(TileKind.MAP, other, Outcome.Answer(200, emptyMap(), ByteArray(10)), clock.now, claimBy = first.id))
        s.tiles.claim(second.id, TileKind.MAP, key)

        assertTrue(s.regions.remove(first.id))
        assertNull(s.regions.region(first.id))
        assertEquals(emptyList<RegionTile>(), s.regions.tiles(first.id))
        assertEquals(listOf(second.id), s.regions.all().map { it.id })
        assertTrue("a tile that another region uses stays with it (REG-6)", s.tiles.claimed(TileKind.MAP, key))
        assertFalse("the rest become browsed tiles (REG-6)", s.tiles.claimed(TileKind.MAP, other))
        assertNotNull(s.tiles.info(TileKind.MAP, other))
        readDb { db ->
            db.rawQuery("SELECT COUNT(*) FROM region_tile WHERE region_id = ?", arrayOf(first.id.toString())).use { c ->
                c.moveToFirst()
                assertEquals(0, c.getInt(0))
            }
        }
    }

    @Test
    fun theRecordsOutliveTheGraph() {
        val s = Started()
        val region = s.regions.add(interlaken, clock.now)!!
        s.regions.markDone(region.id, 0, 700)
        s.regions.close()
        assertNull("after close nothing is read", s.regions.region(region.id))
        assertFalse(s.regions.markDone(region.id, 1, 700))
        val again = Started()
        assertEquals(region.copy(tilesDone = 1, bytes = 700), again.regions.region(region.id))
    }

    @Test
    fun aDatabaseThatCannotBeOpenedGivesResultsAndNoException() {
        val broken = object : AndroidStorage(context) {
            override fun database(name: String, noBackup: Boolean): SQLiteDatabase = throw SQLiteException("disk I/O error")
        }
        val s = Started(broken)
        assertEquals(emptyList<Region>(), s.regions.all())
        assertNull(s.regions.add(interlaken, clock.now))
        assertNull(s.regions.region(1))
        assertEquals(emptyList<RegionTile>(), s.regions.tiles(1))
        assertFalse(s.regions.markDone(1, 0, 1))
        assertFalse(s.regions.complete(1, 1))
        assertFalse(s.regions.remove(1))
    }
}
