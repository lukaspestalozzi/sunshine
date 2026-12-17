package sunshine.app.engine

import android.content.Context
import androidx.activity.ComponentActivity
import androidx.test.core.app.ApplicationProvider
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import sunshine.app.data.AppService
import sunshine.app.data.Connectivity
import sunshine.app.data.FakeClock
import sunshine.app.data.FakeConnectivity
import sunshine.app.data.FakeHttp
import sunshine.app.data.Outcome
import sunshine.app.data.QueuedTasks
import sunshine.app.data.Region
import sunshine.app.data.Regions
import sunshine.app.data.Scheduler
import sunshine.app.data.TileKind
import sunshine.app.data.TileStore
import sunshine.app.platform.Ambient
import sunshine.app.platform.AndroidStorage
import sunshine.app.platform.BackgroundWork
import sunshine.app.platform.Cancellable
import sunshine.app.platform.DeviceState
import sunshine.app.platform.LocationSource
import sunshine.app.platform.Platform
import sunshine.app.platform.Storage
import sunshine.app.testhook.TestHook
import sunshine.core.LatLon
import sunshine.core.TileDecoder
import sunshine.core.TileKey
import sunshine.core.ViewArea

/**
 * The downloads of offline regions (REG-1, REG-3 to REG-6, REG-7's claims, KEEP-3, NETW-4, NETW-8)
 * on the app's real storage under Robolectric, a clock and tasks that move only when the test moves
 * them, and a network that the test answers.
 */
@RunWith(RobolectricTestRunner::class)
class RegionDownloaderTest {
    private val context: Context = ApplicationProvider.getApplicationContext()
    private val clock = FakeClock()
    private val tasks = QueuedTasks()
    private val http = FakeHttp(clock)
    private val network = FakeConnectivity()
    private val work = FakeWork()
    private val device = FakeDevice()
    private val platform = RegionPlatform(clock, tasks, http, network, AndroidStorage(context), work, device)
    private val closing = ArrayList<AppService>()

    private val connectivity = Connectivity(platform).also { closing.add(it) }
    private val scheduler = Scheduler(platform, connectivity).also { closing.add(it) }
    private val tiles = TileStore(platform).also { closing.add(it) }
    private val regions = Regions(platform, tiles).also { closing.add(it) }

    /** Small areas at map zoom 17: few map tiles (the elevation tiles' margins stay). */
    private val interlaken = ViewArea(LatLon(46.6863, 7.8632), 17.0, 100.0, 100.0)
    private val lauterbrunnen = ViewArea(LatLon(46.5935, 7.9091), 17.0, 100.0, 100.0)

    /** The answer of each address, 200 with a body of 100 bytes unless set; a negative one is none. */
    private val answers = HashMap<String, Int>()

    /** The addresses whose 200 has a body that does not decode (NETW-6). */
    private val unreadable = HashSet<String>()

    /** The body of a 200: [UNREADABLE] for the addresses in [unreadable], else 100 bytes. */
    private fun body(url: String): ByteArray = if (url in unreadable) UNREADABLE.copyOf() else ByteArray(100)

    /** The graph's check of a body, here: every body decodes but [UNREADABLE]. */
    @Suppress("UNUSED_PARAMETER")
    private fun readable(kind: TileKind, key: TileKey, body: ByteArray): Boolean = !body.contentEquals(UNREADABLE)

    /** The requests that the test has answered. */
    private val answered = java.util.Collections.newSetFromMap(java.util.IdentityHashMap<FakeHttp.Exchange, Boolean>())

    private class FakeWork : BackgroundWork {
        var ensured = 0
        var queued = 0
        var cancelled = 0
        var low = false

        override fun ensureDownloadWork() {
            ensured++
        }

        override fun queueDownloadWork() {
            queued++
        }

        override fun cancelDownloadWork() {
            cancelled++
        }

        override fun storageLow(): Boolean = low

        val listeners = ArrayList<() -> Unit>()

        override fun onStorageChange(listener: () -> Unit): Cancellable {
            listeners.add(listener)
            return Cancellable { listeners.remove(listener) }
        }

        /** The platform's broadcast of a change of "storage low" reaches the app. */
        fun change(low: Boolean) {
            this.low = low
            listeners.toList().forEach { it() }
        }
    }

    private class FakeDevice : DeviceState {
        var allowed = true
        var asked = 0

        override fun reducedMotion() = false

        override fun screenReaderOn() = false

        override fun keepScreenOn(activity: android.app.Activity, on: Boolean) {}

        override fun open(address: String) {}

        override fun openAppSettings() {}

        override fun openLocationSettings() {}

        override fun notificationsAllowed() = allowed

        override fun askNotifications(activity: ComponentActivity) {
            asked++
        }
    }

    private class RegionPlatform(
        override val clock: FakeClock,
        override val tasks: QueuedTasks,
        override val http: FakeHttp,
        override val connectivity: FakeConnectivity,
        override val storage: Storage,
        override val work: BackgroundWork,
        override val device: DeviceState
    ) : Platform {
        override val ambient: Ambient get() = error("no ambient in this test")
        override val location: LocationSource get() = error("no location in this test")
        override val decoder: TileDecoder = TileDecoder { null }
        override val cores: Int = 2
        override val hook: TestHook? = null
    }

    /** What the platform's work heard. */
    private class Run : DownloadRun {
        val shown = ArrayList<Int>()
        var finished = 0

        override fun show(percent: Int) {
            shown.add(percent)
        }

        override fun finished() {
            finished++
        }
    }

    @After
    fun close() {
        closing.asReversed().forEach { it.close() }
    }

    /** The downloader of a graph, and the app's start (it reads the records at the first use). */
    private fun start(): RegionDownloader = RegionDownloader(platform, regions, tiles, scheduler, connectivity, ::readable).also {
        closing.add(it)
        it.onForeground()
        tasks.runAll()
    }

    private fun url(kind: TileKind, key: TileKey) = if (kind == TileKind.MAP) {
        "https://tile.opentopomap.org/${key.z}/${key.x}/${key.y}.png"
    } else {
        "https://tiles.mapterhorn.com/${key.z}/${key.x}/${key.y}.webp"
    }

    /** Answers every open request as [answers] says, runs what follows, and lets [seconds] s pass, a second at a time. */
    private fun pass(seconds: Int) {
        repeat(seconds) {
            tasks.runAll()
            for (e in http.open()) {
                if (e in answered) continue
                val status = answers[e.url] ?: 200
                if (status < 0) continue
                answered.add(e)
                e.answer(status = status, body = if (status == 200) body(e.url) else ByteArray(0))
                tasks.runAll()
            }
            tasks.runAll()
            clock.advance(1_000) { tasks.runAll() }
            tasks.runAll()
        }
    }

    /** Answers what is open and runs what follows, without letting time pass. */
    private fun settle() {
        tasks.runAll()
        while (true) {
            val open = http.open().filter { it !in answered }
            if (open.isEmpty()) return
            for (e in open) {
                answered.add(e)
                e.answer(status = answers[e.url] ?: 200, body = body(e.url))
            }
            tasks.runAll()
        }
    }

    private fun requests(kind: TileKind, key: TileKey) = http.urls().count { it == url(kind, key) }

    private fun record(id: Long): Region = regions.region(id)!!

    // --- the work ------------------------------------------------------------------------------------------------

    @Test
    fun anIncompleteRegionSchedulesTheWorkAndDownloadsOnlyWhileTheWorkRuns() {
        val region = regions.add(interlaken, clock.now)!!
        val downloader = start()
        assertEquals(listOf(region), downloader.regionList.value)
        assertEquals(region.id, downloader.inWork.value)
        assertNull(downloader.interruption.value)
        assertEquals("the work is scheduled at the start (ANDROID-3)", 1, work.ensured)
        pass(5)
        assertEquals("nothing is fetched before the platform runs the work", 0, http.sent.size)

        val run = Run()
        downloader.workStarted(run)
        pass(120)
        val done = record(region.id)
        assertNotNull("the region is complete", done.completedMs)
        assertEquals(done.tilesTotal, done.tilesDone)
        assertEquals(100L * done.tilesTotal, done.bytes)
        assertEquals(1, run.finished)
        assertEquals("the progress grows to 99 % and never shows 100 % while the work runs", 99, run.shown.last())
        assertEquals(run.shown.sorted(), run.shown)
        assertEquals(0, run.shown.first())
        assertNull(downloader.inWork.value)
        assertEquals(done.completedMs, downloader.regionList.value.single().completedMs)
        for (t in regions.tiles(region.id)) {
            assertTrue(t.done)
            assertEquals("each tile once: ${t.key}", 1, requests(t.kind, t.key))
            assertTrue("each tile claimed by its region (REG-7)", tiles.claimed(t.kind, t.key))
        }
    }

    @Test
    fun regionRequestsKeepToTheLimitsOfNetw4() {
        val region = regions.add(interlaken, clock.now)!!
        val downloader = start()
        downloader.workStarted(Run())
        repeat(30) {
            tasks.runAll()
            val open = http.open().filter { it !in answered }
            assertTrue("at most 2 in progress per server", open.count { it.url.contains("opentopomap") } <= 2)
            assertTrue("at most 2 in progress per server", open.count { it.url.contains("mapterhorn") } <= 2)
            pass(1)
        }
        val starts = http.sent.filter { it.url.contains("mapterhorn") }.groupingBy { it.sentAt / 1000 }.eachCount()
        assertTrue("at most 5 started in any second: $starts", starts.values.all { it <= 5 })
        assertTrue(record(region.id).tilesDone > 0)
    }

    @Test
    fun aTileAlreadyKeptCountsWithoutARequestWhateverItsAge() {
        val region = regions.add(interlaken, clock.now)!!
        val first = regions.tiles(region.id).first()
        assertTrue(tiles.write(first.kind, first.key, Outcome.Answer(200, emptyMap(), ByteArray(70)), 0))
        val downloader = start()
        downloader.workStarted(Run())
        pass(120)
        assertEquals(0, requests(first.kind, first.key))
        assertTrue(tiles.claimed(first.kind, first.key))
        val done = record(region.id)
        assertNotNull(done.completedMs)
        assertEquals(100L * (done.tilesTotal - 1) + 70, done.bytes)
    }

    @Test
    fun tilesThatAreNotPublishedCountTowardsACompleteRegion() {
        val region = regions.add(interlaken, clock.now)!!
        val z14 = regions.tiles(region.id).filter { it.kind == TileKind.ELEVATION && it.key.z == 14 }
        assertTrue(z14.isNotEmpty())
        z14.forEach { answers[url(it.kind, it.key)] = 404 }
        val downloader = start()
        downloader.workStarted(Run())
        pass(120)
        assertNotNull(record(region.id).completedMs)
        for (t in z14) {
            assertTrue(tiles.info(t.kind, t.key)!!.notPublished)
            assertEquals(1, requests(t.kind, t.key))
        }
    }

    @Test
    fun aTileThatFailsIsAskedForAgainAfterGrowingWaitsAndTheRegionReads99() {
        val region = regions.add(interlaken, clock.now)!!
        val failing = regions.tiles(region.id).first()
        answers[url(failing.kind, failing.key)] = 500
        val downloader = start()
        val run = Run()
        downloader.workStarted(run)
        pass(180)
        assertNull(record(region.id).completedMs)
        assertEquals(99, downloader.regionList.value.single().percent)
        assertEquals(99, run.shown.last())
        assertNull("it downloads, it does not wait", downloader.interruption.value)
        val times = http.sent.filter { it.url == url(failing.kind, failing.key) }.map { it.sentAt }
        val waits = times.zipWithNext { a, b -> (b - a) / 1000 }
        assertEquals("NETW-8: 5 s, doubled at each failure: $times", listOf(5L, 10L, 20L, 40L, 80L), waits.take(5).map { (it / 5) * 5 })
        assertTrue(waits.zipWithNext().all { (a, b) -> b >= a })

        answers.remove(url(failing.kind, failing.key))
        pass(400)
        assertNotNull(record(region.id).completedMs)
        assertEquals(1, run.finished)
        assertTrue("never more often than the waits allow", times.size <= 7)
    }

    @Test
    fun anUnreadableAnswerIsAFailureNotAKeptTile() {
        val region = regions.add(interlaken, clock.now)!!
        val bad = regions.tiles(region.id).first { it.kind == TileKind.ELEVATION }
        unreadable.add(url(bad.kind, bad.key))
        val downloader = start()
        downloader.workStarted(Run())
        pass(180)
        assertNull("NETW-6: an unreadable answer is a failure, so the region is not complete", record(region.id).completedMs)
        assertEquals(99, downloader.regionList.value.single().percent)
        assertNull("it is not kept", tiles.info(bad.kind, bad.key))
        val times = http.sent.filter { it.url == url(bad.kind, bad.key) }.map { it.sentAt }
        val waits = times.zipWithNext { a, b -> ((b - a) / 1000 / 5) * 5 }
        assertEquals("asked for again after the waits of NETW-8: $times", listOf(5L, 10L, 20L, 40L), waits.take(4))

        unreadable.clear()
        pass(400)
        assertNotNull(record(region.id).completedMs)
        assertNotNull(tiles.info(bad.kind, bad.key))
    }

    @Test
    fun theWaitsGrowTo5MinAtMost() {
        assertEquals(
            listOf(5_000L, 10_000L, 20_000L, 40_000L, 80_000L, 160_000L, 300_000L, 300_000L),
            (1..8).map {
                RegionDownloader.delay(it)
            }
        )
    }

    // --- interruptions ---------------------------------------------------------------------------------------------

    @Test
    fun offlineTheDownloadWaitsForTheNetworkAndGoesOnWithoutFetchingAgain() {
        val region = regions.add(interlaken, clock.now)!!
        val downloader = start()
        downloader.workStarted(Run())
        pass(4)
        val before = record(region.id).tilesDone
        assertTrue(before > 0)
        network.set(false)
        tasks.runAll()
        assertEquals(Interruption.NETWORK, downloader.interruption.value)
        assertEquals(region.id, downloader.inWork.value)
        val sent = http.sent.size
        pass(30)
        assertEquals("nothing is sent while offline", sent, http.sent.size)

        network.set(true)
        tasks.runAll()
        assertNull(downloader.interruption.value)
        pass(120)
        assertNotNull(record(region.id).completedMs)
        for (t in regions.tiles(region.id)) assertEquals("each tile once: ${t.key}", 1, requests(t.kind, t.key))
    }

    @Test
    fun anAnswerThatComesAfterThePauseIsKeptAndNotFetchedAgain() {
        val region = regions.add(interlaken, clock.now)!!
        val downloader = start()
        downloader.workStarted(Run())
        tasks.runAll()
        val open = http.open()
        assertTrue(open.isNotEmpty())
        network.set(false)
        tasks.runAll()
        for (e in open) {
            answered.add(e)
            e.answer(body = ByteArray(100))
        }
        tasks.runAll()
        network.set(true)
        pass(120)
        assertNotNull(record(region.id).completedMs)
        for (e in open) assertEquals(1, http.urls().count { it == e.url })
    }

    @Test
    fun lowStorageInterruptsTheDownloadUntilTheWorkRunsAgain() {
        work.low = true
        val region = regions.add(interlaken, clock.now)!!
        val downloader = start()
        assertEquals(Interruption.STORAGE, downloader.interruption.value)
        val stop = downloader.workStarted(Run())
        pass(60)
        assertEquals("nothing is fetched while storage is low (KEEP-3)", 0, http.sent.size)
        stop.cancel()
        work.low = false
        val run = Run()
        downloader.workStarted(run)
        assertNull(downloader.interruption.value)
        pass(120)
        assertNotNull(record(region.id).completedMs)
        assertEquals(1, run.finished)
    }

    @Test
    fun theReasonFollowsStorageThatBecomesLowAfterTheWorkStopped() {
        regions.add(interlaken, clock.now)
        val downloader = start()
        val stop = downloader.workStarted(Run())
        pass(1)
        // Emulator round 7: the platform stopped the work before its broadcast reached the app.
        stop.cancel()
        tasks.runAll()
        assertNull(downloader.interruption.value)
        work.change(low = true)
        assertEquals("the status line says why the region waits (KEEP-3)", Interruption.STORAGE, downloader.interruption.value)
        work.change(low = false)
        assertNull(downloader.interruption.value)
        downloader.close()
        assertTrue("a closed downloader no longer listens", work.listeners.isEmpty())
    }

    @Test
    fun theNetworkComesBeforeStorageAsTheReason() {
        work.low = true
        network.set(false)
        regions.add(interlaken, clock.now)
        val downloader = start()
        assertEquals(Interruption.NETWORK, downloader.interruption.value)
    }

    @Test
    fun aStoppedWorkStopsTheDownloadAndANewOneGoesOn() {
        val region = regions.add(interlaken, clock.now)!!
        val downloader = start()
        val first = Run()
        val stop = downloader.workStarted(first)
        pass(4)
        stop.cancel()
        tasks.runAll()
        val sent = http.sent.size
        pass(30)
        assertEquals(sent, http.sent.size)
        assertEquals("a stop is no end", 0, first.finished)
        assertEquals(region.id, downloader.inWork.value)
        val second = Run()
        downloader.workStarted(second)
        pass(120)
        assertNotNull(record(region.id).completedMs)
        assertEquals(1, second.finished)
        for (t in regions.tiles(region.id)) assertEquals(1, requests(t.kind, t.key))
    }

    @Test
    fun aClosedGraphEndsNoRunAndFetchesNothingMore() {
        regions.add(interlaken, clock.now)
        val downloader = start()
        val run = Run()
        downloader.workStarted(run)
        pass(3)
        downloader.close()
        val sent = http.sent.size
        pass(30)
        assertEquals(sent, http.sent.size)
        assertEquals("the platform goes on with the work in the next process", 0, run.finished)
    }

    @Test
    fun aDownloadGoesOnInTheNextGraphWithoutFetchingAgain() {
        val region = regions.add(interlaken, clock.now)!!
        val first = start()
        first.workStarted(Run())
        pass(6)
        // The end of the process comes when the app is idle: what was sent has been answered.
        settle()
        first.close()
        val second = start()
        val run = Run()
        second.workStarted(run)
        pass(120)
        assertNotNull(record(region.id).completedMs)
        for (t in regions.tiles(region.id)) assertEquals(1, requests(t.kind, t.key))
        assertEquals(1, run.finished)
    }

    // --- several regions, adding and removing ----------------------------------------------------------------------

    @Test
    fun regionsDownloadOneAtATimeInTheOrderAdded() {
        val older = regions.add(interlaken, clock.now)!!
        val newer = regions.add(lauterbrunnen, clock.now)!!
        val downloader = start()
        assertEquals(listOf(newer.id, older.id), downloader.regionList.value.map { it.id })
        assertEquals(older.id, downloader.inWork.value)
        val run = Run()
        downloader.workStarted(run)
        var sawSecond = false
        repeat(200) {
            pass(1)
            if (downloader.inWork.value == newer.id) sawSecond = true
            if (record(newer.id).tilesDone > 0) assertNotNull("the second waits until the first is complete", record(older.id).completedMs)
        }
        assertTrue(sawSecond)
        assertNotNull(record(newer.id).completedMs)
        assertEquals(1, run.finished)
        assertTrue(downloader.regionList.value.all { it.complete })
    }

    @Test
    fun anAddedRegionComesAtTheTopAndQueuesTheWork() {
        val downloader = start()
        downloader.add(interlaken)
        tasks.runAll()
        val region = downloader.regionList.value.single()
        assertEquals(interlaken, region.area)
        assertEquals(clock.now, region.addedMs)
        assertEquals(region.id, downloader.inWork.value)
        assertEquals("the work is scheduled for it", 1, work.queued)
        downloader.add(lauterbrunnen)
        tasks.runAll()
        assertEquals(listOf(lauterbrunnen, interlaken), downloader.regionList.value.map { it.area })
        assertEquals(region.id, downloader.inWork.value)
    }

    @Test
    fun aRegionAddedWhileTheWorkRunsIsDownloadedByIt() {
        regions.add(interlaken, clock.now)
        val downloader = start()
        val run = Run()
        downloader.workStarted(run)
        pass(3)
        downloader.add(lauterbrunnen)
        tasks.runAll()
        assertEquals(0, work.queued)
        pass(240)
        assertTrue(downloader.regionList.value.all { it.complete })
        assertEquals(1, run.finished)
    }

    @Test
    fun nothingIsReadWhileTheGraphIsOnlyBuilt() {
        regions.add(interlaken, clock.now)
        val downloader = RegionDownloader(platform, regions, tiles, scheduler, connectivity, ::readable).also { closing.add(it) }
        assertEquals(0, tasks.queued)
        assertEquals(emptyList<Region>(), downloader.regionList.value)
        assertEquals(0, work.ensured)
    }

    @Test
    fun anAdditionBeforeTheRecordsAreReadWaitsForThem() {
        regions.add(interlaken, clock.now)
        val downloader = RegionDownloader(platform, regions, tiles, scheduler, connectivity, ::readable).also { closing.add(it) }
        downloader.add(lauterbrunnen)
        tasks.runAll()
        assertEquals(listOf(lauterbrunnen, interlaken), downloader.regionList.value.map { it.area })
        assertEquals(listOf(2L, 1L), downloader.regionList.value.map { it.id })
    }

    @Test
    fun aRemovedRegionGoesAtOnceItsDownloadStopsAndItsClaimsAreReleased() {
        val region = regions.add(interlaken, clock.now)!!
        val downloader = start()
        val run = Run()
        downloader.workStarted(run)
        pass(4)
        val kept = regions.tiles(region.id).first { it.done }
        assertTrue(tiles.claimed(kept.kind, kept.key))
        var answer: Boolean? = null
        downloader.remove(region.id) { answer = it }
        assertEquals("it disappears at once", emptyList<Region>(), downloader.regionList.value)
        assertNull(downloader.inWork.value)
        val sent = http.sent.size
        tasks.runAll()
        pass(60)
        assertEquals(true, answer)
        assertEquals("its download stops", sent, http.sent.size)
        assertNull(regions.region(region.id))
        assertFalse("its tiles become browsed tiles (REG-6)", tiles.claimed(kept.kind, kept.key))
        assertNotNull(tiles.info(kept.kind, kept.key))
        assertEquals("nothing is left: the work ends", 1, run.finished)
    }

    @Test
    fun aRemovalThatFailsPutsTheRegionBack() {
        val region = regions.add(interlaken, clock.now)!!
        val downloader = start()
        regions.close()
        var answer: Boolean? = null
        downloader.remove(region.id) { answer = it }
        tasks.runAll()
        assertEquals(false, answer)
        assertEquals(listOf(region.id), downloader.regionList.value.map { it.id })
        assertEquals(region.id, downloader.inWork.value)
    }

    @Test
    fun aRecordReadBeforeTheRemovalButHeardAfterItNeitherBringsTheRegionBackNorBlocksTheNextOne() {
        val region = regions.add(interlaken, clock.now)!!
        val next = regions.add(lauterbrunnen, clock.now)!!
        val first = regions.tiles(region.id).first()
        assertTrue(tiles.write(first.kind, first.key, Outcome.Answer(200, emptyMap(), ByteArray(70)), 0))
        val downloader = start()
        // The io pool's threads run side by side: the kept tile's lookup reads the region's record
        // before the removal deletes it, and its result reaches the main thread after the removal's.
        tasks.hold("offline regions: tile")
        downloader.workStarted(Run())
        tasks.runAll()
        var answer: Boolean? = null
        downloader.remove(region.id) { answer = it }
        tasks.runAll()
        assertEquals(true, answer)
        tasks.deliverHeld()
        tasks.runAll()
        assertEquals("the removed region stays away (REG-6)", listOf(next.id), downloader.regionList.value.map { it.id })
        assertEquals("the next region is in work", next.id, downloader.inWork.value)
        pass(120)
        assertNotNull("and downloads", record(next.id).completedMs)
    }

    @Test
    fun aLookupThatClaimsATileAfterTheRemovalReleasedItsClaimsLeavesNoClaim() {
        val region = regions.add(interlaken, clock.now)!!
        val list = regions.tiles(region.id)
        val downloader = start()
        downloader.workStarted(Run())
        // The tiles' lookups are queued; the removal's work runs before theirs, as the io pool may run it.
        assertTrue(tasks.runUntil("offline regions: tile"))
        var answer: Boolean? = null
        downloader.remove(region.id) { answer = it }
        assertTrue(tasks.runFirst("offline regions: region"))
        assertEquals(true, answer)
        tasks.runAll()
        pass(10)
        for (t in list) {
            assertFalse("no claim of the removed region stays: ${t.key}", tiles.claimed(t.kind, t.key))
        }
    }

    @Test
    fun aRemovalThatFailsDoesNotEndTheWorkOfTheRegionItPutsBack() {
        val region = regions.add(interlaken, clock.now)!!
        val downloader = start()
        val run = Run()
        downloader.workStarted(run)
        tasks.runAll()
        regions.close()
        var answer: Boolean? = null
        downloader.remove(region.id) { answer = it }
        tasks.runAll()
        assertEquals(false, answer)
        assertEquals(listOf(region.id), downloader.regionList.value.map { it.id })
        assertEquals("the work goes on with it (REG-5)", 0, run.finished)
        assertEquals(region.id, downloader.inWork.value)
    }

    @Test
    fun aWorkWithNothingToDoEndsAtOnce() {
        val downloader = start()
        val run = Run()
        downloader.workStarted(run)
        assertEquals(1, run.finished)
        assertEquals(emptyList<Int>(), run.shown)
        assertEquals("no work is scheduled without a region", 0, work.ensured)
    }

    @Test
    fun aRegionWhoseTilesAreAllDoneCompletes() {
        val region = regions.add(interlaken, clock.now)!!
        regions.tiles(region.id).forEach { regions.markDone(region.id, it.position, 10) }
        val downloader = start()
        val run = Run()
        downloader.workStarted(run)
        tasks.runAll()
        assertNotNull(record(region.id).completedMs)
        assertEquals(0, http.sent.size)
        assertEquals(1, run.finished)
    }

    @Test
    fun theWorkIsScheduledAgainWhenTheAppComesToTheFront() {
        regions.add(interlaken, clock.now)
        val downloader = start()
        assertEquals(1, work.ensured)
        downloader.onForeground()
        assertEquals(2, work.ensured)
        downloader.workStarted(Run())
        downloader.onForeground()
        assertEquals("not while it runs", 2, work.ensured)
    }

    private companion object {
        /** A body that the graph's check finds unreadable. */
        val UNREADABLE = ByteArray(100) { 0x55 }
    }
}
