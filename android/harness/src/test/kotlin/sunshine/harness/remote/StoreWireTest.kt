package sunshine.harness.remote

import android.os.Bundle
import org.json.JSONObject
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertSame
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import sunshine.harness.geo.TileKeyH
import sunshine.harness.run.Kept
import sunshine.harness.side.StoreOp
import sunshine.harness.world.StoredFormats

/** The operations on the app's files and their results through a `Parcel` (design-stages-2-3.md R9, step 3a.3). */
@RunWith(RobolectricTestRunner::class)
class StoreWireTest {
    private fun roundTrip(op: StoreOp<*>): StoreOp<*> = StoreWire.getOp(Bundle().also { StoreWire.putOp(it, op) })

    private fun <R> resultOf(op: StoreOp<R>, result: R): R =
        Wire.read(Wire.bytes { StoreWire.writeResult(it, op, result) }) { StoreWire.readResult(it, op) }

    @Test
    fun answersAndPlacesKeepEveryField() {
        val place = StoredFormats.Place("o1", "Bern", JSONObject("""{"type":"Feature","n":1}"""))
        val op = StoreOp.SaveAnswers(listOf(StoredFormats.Answer("Be", 46.9, 7.4, "{}", listOf(place), 12L)), listOf(place to 7L))
        val read = roundTrip(op) as StoreOp.SaveAnswers
        val answer = read.answers.single()
        assertEquals(
            listOf("Be", 46.9, 7.4, "{}", 12L),
            listOf(answer.text, answer.biasLat, answer.biasLon, answer.body, answer.receivedMs)
        )
        assertEquals("Bern", answer.places.single().title)
        assertEquals(1, answer.places.single().feature.getInt("n"))
        assertEquals("o1" to 7L, read.extraPlaces.single().let { it.first.obj to it.second })
    }

    @Test
    fun aLargeTileBodyCrossesBesideTheParcelOnce() {
        val body = ByteArray(Rpc.INLINE_MAX * 4) { (it % 251).toByte() }
        val args = Bundle().also {
            StoreWire.putOp(it, StoreOp.WriteTile("terrain", TileKeyH(12, 1, 2), StoredFormats.TileAnswer(body, emptyMap()), 0L))
        }
        // The operation's own bytes stay small: the body is not marshalled into them.
        assertTrue(Rpc.getBytes(args, SideMethods.BYTES)!!.size < 1024)
        assertArrayEquals(body, (StoreWire.getOp(args) as StoreOp.WriteTile).answer.body)
    }

    @Test
    fun aTileKeepsItsBodyHeadersAndClaim() {
        val op = StoreOp.WriteTile(
            "terrain",
            TileKeyH(12, 2130, 1440),
            StoredFormats.TileAnswer(byteArrayOf(1, 2, 3), mapOf("etag" to "x")),
            5L,
            9L
        )
        val read = roundTrip(op) as StoreOp.WriteTile
        assertEquals(listOf("terrain", TileKeyH(12, 2130, 1440), 5L, 9L), listOf(read.kind, read.key, read.receivedMs, read.claimBy))
        assertArrayEquals(byteArrayOf(1, 2, 3), read.answer.body)
        assertEquals(mapOf("etag" to "x"), read.answer.headers)
        val unpublished = roundTrip(
            StoreOp.WriteTile("terrain", TileKeyH(1, 0, 0), StoredFormats.TileAnswer(null, emptyMap()), 0L)
        ) as StoreOp.WriteTile
        assertNull(unpublished.answer.body)
        assertNull(unpublished.claimBy)
    }

    @Test
    fun aRegionKeepsItsTiles() {
        val region = StoredFormats.Region(
            46.9, 7.4, 12.0, 390.0, 844.0, 46.8, 7.3, 47.0, 7.5, 3L, 1000L, null,
            listOf(
                Triple("terrain", TileKeyH(9, 1, 2), true)
            )
        )
        val read = (roundTrip(StoreOp.WriteRegion(4L, region)) as StoreOp.WriteRegion)
        assertEquals(4L, read.id)
        assertEquals(
            listOf(46.9, 7.4, 12.0, 390.0, 844.0, 46.8, 7.3, 47.0, 7.5),
            read.region.let {
                listOf(it.centerLat, it.centerLon, it.zoom, it.widthPt, it.heightPt, it.south, it.west, it.north, it.east)
            }
        )
        assertNull(read.region.completedMs)
        assertEquals(region.tiles, read.region.tiles)
    }

    @Test
    fun theOtherOperationsAndTheObjects() {
        assertEquals("bern", (roundTrip(StoreOp.PlaceCount("bern")) as StoreOp.PlaceCount).title)
        assertNull((roundTrip(StoreOp.PlaceCount(null)) as StoreOp.PlaceCount).title)
        assertEquals("terrain", (roundTrip(StoreOp.TileBytes("terrain")) as StoreOp.TileBytes).kind)
        assertEquals(TileKeyH(3, 4, 5), (roundTrip(StoreOp.TileState("t", TileKeyH(3, 4, 5))) as StoreOp.TileState).key)
        val settings = roundTrip(StoreOp.CommitSettings(mapOf("start_at" to "last-view"), lastViewOnly = true)) as StoreOp.CommitSettings
        assertEquals(mapOf("start_at" to "last-view") to true, settings.rows to settings.lastViewOnly)
        assertSame(StoreOp.AnswerTexts, roundTrip(StoreOp.AnswerTexts))
        assertSame(StoreOp.NextRegionId, roundTrip(StoreOp.NextRegionId))
        assertSame(StoreOp.BreakSettings, roundTrip(StoreOp.BreakSettings))
        assertSame(StoreOp.ClearCache, roundTrip(StoreOp.ClearCache))
        assertSame(StoreOp.AppFiles, roundTrip(StoreOp.AppFiles))
        assertEquals(Kept.SETTINGS, (roundTrip(StoreOp.BackupPlaces(Kept.SETTINGS)) as StoreOp.BackupPlaces).kept)
    }

    @Test
    fun theResults() {
        assertEquals(42L, resultOf(StoreOp.TileBytes("t"), 42L))
        assertEquals(3, resultOf(StoreOp.PlaceCount(null), 3))
        assertEquals(listOf("a", "b"), resultOf(StoreOp.AnswerTexts, listOf("a", "b")))
        val row = StoredFormats.TileRow(false, 10L, 2L, "{}")
        assertEquals(
            StoreOp.TileState.Reading(10L, row),
            resultOf(StoreOp.TileState("t", TileKeyH(1, 1, 1)), StoreOp.TileState.Reading(10L, row))
        )
        assertEquals(
            StoreOp.TileState.Reading(null, null),
            resultOf(StoreOp.TileState("t", TileKeyH(1, 1, 1)), StoreOp.TileState.Reading(null, null))
        )
        val stopped = resultOf(StoreOp.CommitSettings(emptyMap(), true), StoreOp.CommitSettings.Result("home", null))
        assertEquals(StoreOp.CommitSettings.Result("home", null), stopped)
        assertEquals(Unit, resultOf(StoreOp.BreakSettings, Unit))
        assertEquals(Unit, resultOf(StoreOp.ClearCache, Unit))
        assertEquals(listOf("/data/a", "/data/b"), resultOf(StoreOp.AppFiles, listOf("/data/a", "/data/b")))
        val placed =
            resultOf(
                StoreOp.BackupPlaces(Kept.SAVED_PLACES),
                StoreOp.BackupPlaces.Placed(
                    listOf("/d/no_backup/places.db"),
                    "/d",
                    listOf("/d/no_backup", "/d/cache"),
                    listOf("file" to "/d/files", "external" to null)
                )
            )
        assertEquals(
            listOf(
                listOf("/d/no_backup/places.db"),
                "/d",
                listOf("/d/no_backup", "/d/cache"),
                listOf(
                    "file" to "/d/files",
                    "external" to null
                )
            ),
            listOf(placed.files, placed.dataDir, placed.never, placed.domains)
        )
    }
}
