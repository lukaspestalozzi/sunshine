package sunshine.app.state

import android.content.Context
import androidx.compose.runtime.State
import androidx.compose.runtime.mutableStateOf
import androidx.test.core.app.ApplicationProvider
import java.io.File
import java.time.ZoneId
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import sunshine.app.data.FakeClock
import sunshine.app.data.FakeConnectivity
import sunshine.app.data.Outcome
import sunshine.app.data.QueuedTasks
import sunshine.app.data.Region
import sunshine.app.data.Settings
import sunshine.app.data.SettingsFormat
import sunshine.app.data.StoredSettings
import sunshine.app.data.TileKind
import sunshine.app.data.TileStore
import sunshine.app.engine.Interruption
import sunshine.app.platform.BackgroundWork
import sunshine.app.platform.Cancellable
import sunshine.app.platform.Clock
import sunshine.app.platform.ConnectivitySource
import sunshine.app.platform.Platform
import sunshine.app.platform.RealPlatform
import sunshine.app.platform.Tasks
import sunshine.core.Bounds
import sunshine.core.Camera
import sunshine.core.CoordFormat
import sunshine.core.LatLon
import sunshine.core.TileKey
import sunshine.core.ViewArea
import sunshine.core.estimateLine
import sunshine.core.regionElevationTiles
import sunshine.core.regionMapTiles
import sunshine.core.viewBounds

/**
 * The `Offline maps` page's state (REG-2, REG-3, REG-6, REG-7, KEEP-3, KEEP-4) over a source of
 * regions that the test sets, the app's own tile store on Robolectric's storage, its settings and
 * its router; work runs only when the test runs it.
 */
@RunWith(RobolectricTestRunner::class)
class RegionsStateTest {
    private val context: Context = ApplicationProvider.getApplicationContext()
    private val clock = FakeClock()
    private val tasks = QueuedTasks()
    private val network = FakeConnectivity(true)
    private var low = false
    private val work = object : BackgroundWork {
        override fun ensureDownloadWork() {}

        override fun cancelDownloadWork() {}

        override fun storageLow(): Boolean = low
    }
    private val platform: Platform = object : Platform by RealPlatform(context) {
        override val clock: Clock = this@RegionsStateTest.clock
        override val tasks: Tasks = this@RegionsStateTest.tasks
        override val connectivity: ConnectivitySource = network
        override val work: BackgroundWork = this@RegionsStateTest.work
    }

    /** The downloader as the test sets it. */
    private class Source : RegionSource {
        val list = mutableStateOf<List<Region>>(emptyList())
        val work = mutableStateOf<Long?>(null)
        val cause = mutableStateOf<Interruption?>(null)
        val added = ArrayList<ViewArea>()
        val removals = ArrayList<Pair<Long, (Boolean) -> Unit>>()

        override val regionList: State<List<Region>> = list
        override val inWork: State<Long?> = work
        override val interruption: State<Interruption?> = cause

        override fun add(area: ViewArea) {
            added += area
        }

        override fun remove(regionId: Long, done: (Boolean) -> Unit) {
            removals += regionId to done
        }
    }

    private val interlaken = LatLon(46.6863, 7.8632)
    private val lauterbrunnen = LatLon(46.5935, 7.9091)
    private val source = Source()
    private lateinit var settings: Settings
    private lateinit var tiles: TileStore
    private lateinit var camera: CameraState
    private lateinit var router: Router
    private lateinit var state: RegionsState

    @Before
    fun build() {
        File(context.noBackupFilesDir, "tiles").deleteRecursively()
        File(context.noBackupFilesDir, "tiles.db").delete()
        val file = platform.storage.preferences(SettingsFormat.PREFERENCES)
        SettingsFormat.write(file.edit().clear(), SettingsFormat.toEntries(StoredSettings(lastView = Camera(interlaken, 17.0)))).commit()
        settings = Settings(platform)
        tiles = TileStore(platform)
        camera = CameraState(platform, settings, LocationState(platform))
        camera.setViewSize(400.0, 850.0)
        camera.launch()
        router = Router(camera)
        state = RegionsState(platform, source, tiles, settings, router)
    }

    @After
    fun close() {
        state.close()
        tiles.close()
    }

    private fun area(centre: LatLon, zoom: Double) = ViewArea(centre, zoom, 400.0, 850.0)

    private fun region(id: Long, centre: LatLon = interlaken, done: Int = 0, total: Int = 100, bytes: Long = 0, completedMs: Long? = null) =
        Region(id, area(centre, 17.0), Bounds(46.6, 7.8, 46.7, 7.9), clock.now, total, done, bytes, completedMs)

    private fun lines(): List<String> = state.statusLines()

    // --- status lines (REG-5, REG-6, KEEP-3, KEEP-4) ------------------------------------------------------

    @Test
    fun aCompleteRegionReadsItsDayInTheDevicesZoneAndItsSizeRoundedHalfUp() {
        // 3 days before 2025-12-21 11:00 UTC; 19 tiles of 1051 KiB are 19.50 MiB.
        val ended = FakeClock.START - 3 * DAY
        source.list.value = listOf(region(1, done = 19, total = 19, bytes = 19L * 1051 * 1024, completedMs = ended))
        assertEquals(listOf("2025-12-18 · 20 MiB"), lines())
        // Late in the evening in Zurich is the next day there, not in UTC.
        source.list.value = listOf(region(1, done = 1, total = 1, bytes = 0, completedMs = 1_766_358_000_000L))
        assertEquals("2025-12-21T23:00:00Z", java.time.Instant.ofEpochMilli(1_766_358_000_000L).toString())
        assertEquals(listOf("2025-12-22 · 0 MiB"), lines())
    }

    @Test
    fun sizesAreWholeMibRoundedHalfUp() {
        assertEquals("3 MiB", RegionsState.mibText(2560L * 1024))
        assertEquals("1 MiB", RegionsState.mibText(1535L * 1024))
        assertEquals("1 MiB", RegionsState.mibText(1432L * 1024))
        assertEquals("0 MiB", RegionsState.mibText(0))
        assertEquals("0 MiB", RegionsState.mibText(512L * 1024 - 1))
        assertEquals("1 MiB", RegionsState.mibText(512L * 1024))
        assertEquals("20 MiB", RegionsState.mibText(19L * 1051 * 1024))
        assertEquals("2048 MiB", RegionsState.mibText(2048L * 1024 * 1024))
    }

    @Test
    fun progressIsRoundedDownAndHundredOnlyWhenComplete() {
        assertEquals(40, RegionsState.percent(40, 100))
        assertEquals(40, RegionsState.percent(809, 2000))
        assertEquals(99, RegionsState.percent(1999, 2000))
        assertEquals(99, RegionsState.percent(99_999, 100_000))
        assertEquals(100, RegionsState.percent(7, 7))
        assertEquals(0, RegionsState.percent(0, 7))
        assertEquals(0, RegionsState.percent(0, 0))
    }

    @Test
    fun theRegionInWorkDownloadsOrWaitsForItsCauseAndTheOthersWait() {
        // The newest first: 3 was added last; 1 is complete; 2 is in work.
        source.list.value = listOf(region(3, done = 0), region(2, done = 40), region(1, done = 100, completedMs = clock.now - DAY))
        source.work.value = 2
        assertEquals(listOf("Waiting", "Downloading 40 %", "2025-12-20 · 0 MiB"), lines())
        source.cause.value = Interruption.NETWORK
        assertEquals(listOf("Waiting", "Incomplete (40 %) · waiting for network", "2025-12-20 · 0 MiB"), lines())
        source.cause.value = Interruption.STORAGE
        assertEquals(listOf("Waiting", "Incomplete (40 %) · waiting for storage", "2025-12-20 · 0 MiB"), lines())
    }

    @Test
    fun withoutARegionInWorkTheOldestIncompleteOneIsNextAndThePlatformSaysWhatItWaitsFor() {
        source.list.value = listOf(region(2, centre = lauterbrunnen, done = 0), region(1, done = 40))
        assertEquals(listOf("Waiting", "Downloading 40 %"), lines())
        assertTrue(state.downloading)
        network.set(false)
        assertEquals(listOf("Waiting", "Incomplete (40 %) · waiting for network"), lines())
        assertFalse(state.downloading)
        network.set(true)
        low = true
        assertEquals(listOf("Waiting", "Incomplete (40 %) · waiting for storage"), lines())
        assertFalse(state.downloading)
        // The downloader's own word wins where it names an incomplete region.
        source.work.value = 2
        assertEquals(listOf("Downloading 0 %", "Waiting"), lines())
        // A region in work that is complete (or gone) names none.
        source.work.value = 99
        assertEquals(listOf("Waiting", "Incomplete (40 %) · waiting for storage"), lines())
    }

    @Test
    fun aRegionIsNamedByItsCentreInTheCurrentCoordinatesFormat() {
        val r = region(1)
        assertEquals("46.6863° N, 7.8632° E", state.name(r))
        settings.update { it.copy(coordinates = CoordFormat.LV95) }
        assertEquals("2'632'479, 1'170'652", state.name(r))
    }

    // --- adding (REG-3) -------------------------------------------------------------------------------

    @Test
    fun theButtonIsDisabledBelowZoom11AndAcrossTheAntimeridianWithItsReason() {
        assertEquals(
            DownloadLine(false, "Zoom in to map zoom 11 or more to download an area"),
            state.downloadLine(area(interlaken, 10.9), false)
        )
        val across = area(LatLon(46.0, 179.99), 12.0)
        assertEquals(DownloadLine(false, "Areas across the 180° meridian cannot be downloaded"), state.downloadLine(across, false))
        state.prepare(area(interlaken, 10.9))
        state.prepare(across)
        assertEquals("nothing to count", 0, tasks.queued)
        assertEquals(DownloadLine(false, "…"), state.downloadLine(null, false))
    }

    @Test
    fun theEstimateIsCountedOnceOffTheMainThreadAndShownOnTheLine() {
        val small = area(interlaken, 17.0)
        assertEquals(DownloadLine(true, "…"), state.downloadLine(small, false))
        state.prepare(small)
        state.prepare(small)
        assertEquals(1, tasks.queued)
        tasks.runAll()
        val b = viewBounds(small)
        val expected = estimateLine(b, regionMapTiles(b).count(), regionElevationTiles(b).count())
        assertEquals(DownloadLine(true, expected), state.downloadLine(small, false))
        assertTrue(expected, Regex("""\d+\.\d × \d+\.\d km, \d+ map tiles and \d+ elevation tiles, about \d+ min""").matches(expected))
        state.prepare(small)
        assertEquals("counted once", 0, tasks.queued)
        // After a tap: disabled with its line, whatever the area.
        assertEquals(DownloadLine(false, "Added to the list below."), state.downloadLine(small, true))
        assertEquals(DownloadLine(false, "Added to the list below."), state.downloadLine(area(interlaken, 5.0), true))
    }

    @Test
    fun theEstimateDoesNotWaitForTheComputeThreadsThatCalculationsHoldWhileTheyWaitForTiles() {
        // A device with two cores has one compute thread; a calculation parked there on an
        // elevation tile that is not answered holds it (emulator: "regions: estimate" never ran).
        val held = object : Tasks by tasks {
            var computeAsked = 0

            override fun <T> compute(label: String, work: (sunshine.core.Cancel) -> T, done: (Result<T>) -> Unit): Cancellable {
                computeAsked++
                return Cancellable {}
            }
        }
        val parked = object : Platform by platform {
            override val tasks: Tasks = held
        }
        val own = RegionsState(parked, source, tiles, settings, router)
        try {
            val small = area(interlaken, 17.0)
            own.prepare(small)
            tasks.runAll()
            val b = viewBounds(small)
            val expected = estimateLine(b, regionMapTiles(b).count(), regionElevationTiles(b).count())
            assertEquals(DownloadLine(true, expected), own.downloadLine(small, false))
            assertEquals("nothing handed to the compute pool", 0, held.computeAsked)
        } finally {
            own.close()
        }
    }

    @Test
    fun theAreaIsTheMapViewWhenSettingsWasOpened() {
        assertNull(state.area)
        router.open(Page.SETTINGS)
        val opened = camera.area.value
        assertEquals(opened, state.area)
        camera.moveTo(Camera(lauterbrunnen, 13.0))
        router.open(Page.OFFLINE_MAPS)
        assertEquals(opened, state.area)
    }

    @Test
    fun addingGoesToTheDownloaderOnlyForAnAreaThatCanBeDownloaded() {
        state.add(area(interlaken, 10.0))
        state.add(area(LatLon(46.0, 179.99), 12.0))
        assertTrue(source.added.isEmpty())
        state.add(area(interlaken, 17.0))
        assertEquals(listOf(area(interlaken, 17.0)), source.added)
    }

    // --- removing (REG-6) -----------------------------------------------------------------------------

    @Test
    fun aRemovedRegionLeavesTheListAtOnceAndComesBackWhereItsRemovalFails() {
        source.list.value = listOf(region(2, centre = lauterbrunnen, done = 10, total = 10, completedMs = clock.now), region(1, done = 0))
        state.remove(2)
        assertEquals(listOf(1L), state.regions.map { it.id })
        assertEquals(listOf("Downloading 0 %"), lines())
        assertNull(state.region(2))
        state.remove(2)
        assertEquals("asked once", 1, source.removals.size)
        val (id, done) = source.removals.single()
        assertEquals(2L, id)
        done(false)
        assertEquals(listOf(2L, 1L), state.regions.map { it.id })
        state.remove(2)
        source.removals.last().second(true)
        source.list.value = listOf(region(1, done = 0))
        assertEquals(listOf(1L), state.regions.map { it.id })
    }

    // --- sizes and clearing (KEEP-4, REG-7) -----------------------------------------------------------

    private fun store(kind: TileKind, key: TileKey, kib: Int, claimBy: Long? = null) {
        val answer = Outcome.Answer(200, mapOf("Cache-Control" to "max-age=86400"), ByteArray(kib * 1024) { 7 })
        assertTrue(tiles.write(kind, key, answer, clock.now, claimBy))
    }

    @Test
    fun theSizesAreReadFromTheTileStoreOffTheMainThread() {
        store(TileKind.MAP, TileKey(13, 4291, 2384), 2560)
        store(TileKind.ELEVATION, TileKey(12, 2145, 1192), 1535)
        assertNull(state.sizes.value)
        state.refreshSizes()
        state.refreshSizes()
        assertNull("not on the main thread", state.sizes.value)
        tasks.runAll()
        assertEquals(2560L * 1024, state.sizes.value?.map)
        assertEquals(1535L * 1024, state.sizes.value?.elevation)
    }

    @Test
    fun clearingRemovesTheBrowsedTilesAndKeepsThoseOfARegion() {
        store(TileKind.MAP, TileKey(13, 4282, 2912), 10)
        store(TileKind.ELEVATION, TileKey(12, 2137, 1445), 10)
        store(TileKind.MAP, TileKey(17, 68415, 46317), 10, claimBy = 1)
        assertNull(state.clearMessage())
        assertTrue(state.clearAvailable)
        state.clearBrowsed()
        state.clearBrowsed()
        tasks.runAll()
        assertEquals("Browsed tiles cleared", state.clearMessage())
        assertNull(tiles.info(TileKind.MAP, TileKey(13, 4282, 2912)))
        assertNull(tiles.info(TileKind.ELEVATION, TileKey(12, 2137, 1445)))
        assertEquals(10L * 1024, tiles.info(TileKind.MAP, TileKey(17, 68415, 46317))?.size)
        assertEquals("the sizes follow", 10L * 1024, state.sizes.value?.map)
        state.forgetClearResult()
        assertNull(state.clearMessage())
    }

    @Test
    fun clearingIsNotAvailableWhileARegionDownloadsAndIsWhileItWaits() {
        source.list.value = listOf(region(1, done = 40))
        source.work.value = 1
        assertFalse(state.clearAvailable)
        assertEquals("Not available while a region is downloading", state.clearMessage())
        state.clearBrowsed()
        assertEquals("nothing is cleared", 0, tasks.queued)
        source.cause.value = Interruption.NETWORK
        assertTrue(state.clearAvailable)
        assertNull(state.clearMessage())
        source.cause.value = Interruption.STORAGE
        assertTrue(state.clearAvailable)
        source.cause.value = null
        source.list.value = listOf(region(1, done = 100, completedMs = clock.now))
        assertTrue("a complete region downloads nothing", state.clearAvailable)
    }

    @Test
    fun aFailedClearingSaysSo() {
        val failing = object : Tasks by tasks {
            override fun <T> io(label: String, work: () -> T, done: (Result<T>) -> Unit): Cancellable =
                tasks.io(label, { throw IllegalStateException("storage") }, done)
        }
        val broken = RegionsState(
            object : Platform by platform {
                override val tasks: Tasks = failing
            },
            source,
            tiles,
            settings,
            router
        )
        broken.clearBrowsed()
        tasks.runAll()
        assertEquals("Browsed tiles could not be cleared", broken.clearMessage())
        broken.close()
    }

    @Test
    fun afterCloseNothingStarts() {
        state.close()
        state.prepare(area(interlaken, 17.0))
        state.refreshSizes()
        state.clearBrowsed()
        state.add(area(interlaken, 17.0))
        assertEquals(0, tasks.queued)
        assertTrue(source.added.isEmpty())
    }

    @Test
    fun theDayOfAStatusFollowsTheGivenZone() {
        val status = RegionStatus.Complete(FakeClock.START, 3L * 1024 * 1024)
        assertEquals("2025-12-21 · 3 MiB", RegionsState.statusText(status, ZoneId.of("Europe/Zurich")))
        assertEquals("2025-12-22 · 3 MiB", RegionsState.statusText(status, ZoneId.of("Pacific/Kiritimati")))
        assertEquals("Waiting", RegionsState.statusText(RegionStatus.Waiting, ZoneId.of("UTC")))
    }

    private companion object {
        const val DAY = 24L * 60 * 60 * 1000
    }
}
