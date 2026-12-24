package sunshine.app.work

import android.Manifest
import android.app.Notification
import android.app.NotificationManager
import android.content.Context
import android.content.pm.ServiceInfo
import android.graphics.Bitmap
import android.os.Looper
import androidx.activity.ComponentActivity
import androidx.test.core.app.ApplicationProvider
import androidx.work.Configuration
import androidx.work.ForegroundInfo
import androidx.work.ListenableWorker
import androidx.work.NetworkType
import androidx.work.WorkInfo
import androidx.work.WorkManager
import androidx.work.impl.ExecutionListener
import androidx.work.impl.WorkManagerImpl
import androidx.work.impl.model.WorkGenerationalId
import androidx.work.testing.TestListenableWorkerBuilder
import androidx.work.testing.WorkManagerTestInitHelper
import com.google.common.util.concurrent.ListenableFuture
import java.io.ByteArrayOutputStream
import java.util.UUID
import java.util.concurrent.CountDownLatch
import java.util.concurrent.ExecutionException
import java.util.concurrent.Executor
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RobolectricTestRunner
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config
import sunshine.app.data.ElevationStore
import sunshine.app.data.FakeHttp
import sunshine.app.data.MapTiles
import sunshine.app.data.Region
import sunshine.app.data.TileKind
import sunshine.app.platform.WorkManagerWork
import sunshine.app.ui.MainActivity
import sunshine.core.LatLon
import sunshine.core.ViewArea

/**
 * The download work (ANDROID-3, REG-5, KEEP-3; design D1, D8 8) in WorkManager's test mode: a
 * download goes on in a new process after the process ended, it goes on without the notification
 * where the platform refuses the foreground job, and the notification is that of D8 8.
 */
@RunWith(RobolectricTestRunner::class)
@Config(application = DownloadApplication::class)
class DownloadWorkerTest {
    private val app: DownloadApplication = ApplicationProvider.getApplicationContext()
    private val interlaken = ViewArea(LatLon(46.6863, 7.8632), 17.0, 100.0, 100.0)
    private val answered = java.util.Collections.newSetFromMap(java.util.IdentityHashMap<FakeHttp.Exchange, Boolean>())

    /** WorkManager's threads of its own, as the scenario run's executor gives them (a stop needs them). */
    private val pool: ExecutorService = Executors.newFixedThreadPool(2)

    @Before
    fun testMode() {
        val configuration = Configuration.Builder().setExecutor(pool).setTaskExecutor(pool).build()
        WorkManagerTestInitHelper.initializeTestWorkManager(app, configuration)
    }

    @After
    fun stopPool() {
        pool.shutdownNow()
    }

    /** Waits until [done] holds, idling the main thread and the app's tasks meanwhile. */
    private fun until(what: String, done: () -> Boolean) {
        repeat(300) {
            idle()
            if (done()) return
            Thread.sleep(10)
        }
        throw AssertionError("not reached: $what; works ${works().map { it.state }}")
    }

    private fun idle() {
        repeat(3) {
            shadowOf(Looper.getMainLooper()).idle()
            app.tasks.runAll()
        }
    }

    /** Tiles that decode (NETW-6): SRC-1's 256 px map tile and a 512 px elevation tile at 1000 m (Terrarium, TERR-1), encoded once. */
    private val mapTile: ByteArray by lazy { png(256, 0xFFC8_B478.toInt()) }
    private val elevationTile: ByteArray by lazy { png(512, 0xFF83_E800.toInt()) }

    private fun png(size: Int, color: Int): ByteArray {
        val bitmap = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888).apply { eraseColor(color) }
        return ByteArrayOutputStream().also { bitmap.compress(Bitmap.CompressFormat.PNG, 100, it) }.toByteArray()
    }

    /** The answer's body for [url]: a map tile for the map server's `.png`, else an elevation tile. */
    private fun tile(url: String): ByteArray = if (url.endsWith(".png")) mapTile else elevationTile

    /** Answers every request with 200 and lets [seconds] s pass, a second at a time. */
    private fun pass(seconds: Int) {
        repeat(seconds) {
            idle()
            for (e in app.http.open()) {
                if (!answered.add(e)) continue
                e.answer(body = tile(e.url))
                idle()
            }
            app.clock.advance(1_000) { app.tasks.runAll() }
            idle()
        }
    }

    /** Waits until WorkManager, which settles a work on its own threads, holds the work in [state]. */
    private fun awaitState(state: WorkInfo.State) = until("the work is $state") { works().singleOrNull()?.state == state }

    /** Answers what is open and runs what follows, without letting time pass: the app is idle. */
    private fun settle() {
        idle()
        while (true) {
            val open = app.http.open().filter { it !in answered }
            if (open.isEmpty()) return
            for (e in open) {
                answered.add(e)
                e.answer(body = tile(e.url))
            }
            idle()
        }
    }

    /**
     * The end of the process for the work [id]: its scheduler no longer runs it, and the worker ends
     * also where it runs in the foreground, which WorkManager's scheduler never stops
     * (`Processor.stopWork`) but the end of the process does; WorkManager puts the work back in its
     * queue, as a new process's WorkManager does with a work that was running.
     */
    private fun processEnds(id: UUID) {
        val manager = WorkManagerImpl.getInstance(app)
        val driver = WorkManagerTestInitHelper.getTestDriver(app)!!
        val generation = works().single { it.id == id }.generation
        val ended = CountDownLatch(1)
        val executions = ExecutionListener { gid, _ -> if (gid.workSpecId == id.toString()) ended.countDown() }
        manager.processor.addExecutionListener(executions)
        try {
            driver.stopRunningWorkWithReason(id, WorkInfo.STOP_REASON_UNKNOWN)
            manager.stopForegroundWork(WorkGenerationalId(id.toString(), generation), WorkInfo.STOP_REASON_UNKNOWN)
            until("the worker has ended") { ended.count == 0L }
        } finally {
            manager.processor.removeExecutionListener(executions)
        }
        // WorkManager hands the work back to its scheduler on its task thread, after the execution ended.
        val handed = CountDownLatch(1)
        manager.workTaskExecutor.executeOnTaskThread { handed.countDown() }
        until("the work is back with its scheduler") { handed.count == 0L }
    }

    private fun works(): List<WorkInfo> = WorkManager.getInstance(app).getWorkInfosForUniqueWork(WorkManagerWork.WORK_NAME).get()

    private fun record(id: Long): Region = app.graph.regions.region(id)!!

    /** A region stored before the start, and the app's start, which schedules the work. */
    private fun startWithRegion(): Region {
        val graph = app.graph
        val region = graph.regions.add(interlaken, app.clock.now)!!
        graph.downloader.onForeground()
        until("the work is scheduled") { works().isNotEmpty() }
        return region
    }

    @Test
    fun theWorkIsUniqueWithTheConstraintsNetworkAndStorageNotLow() {
        startWithRegion()
        awaitState(WorkInfo.State.ENQUEUED)
        val work = works().single()
        assertEquals(NetworkType.CONNECTED, work.constraints.requiredNetworkType)
        assertTrue(work.constraints.requiresStorageNotLow())
        assertTrue(work.tags.contains(DownloadWorker::class.java.name))
        app.graph.platform.work.ensureDownloadWork()
        Thread.sleep(100)
        idle()
        assertEquals("one work, kept", 1, works().size)
        assertEquals("the platform layer names the worker by its class's name", DownloadWorker::class.java.name, WorkManagerWork.WORKER)
    }

    @Test
    fun aDownloadGoesOnByItselfInANewProcessAfterTheProcessEnded() {
        val region = startWithRegion()
        val driver = WorkManagerTestInitHelper.getTestDriver(app)!!
        val id = works().single().id
        driver.setAllConstraintsMet(id)
        awaitState(WorkInfo.State.RUNNING)
        pass(8)
        settle()
        val before = record(region.id)
        assertTrue(before.tilesDone > 0)
        assertEquals(
            "the work runs as a foreground job",
            "androidx.work.impl.foreground.SystemForegroundService",
            shadowOf(app).nextStartedService?.component?.className
        )
        assertNull(before.completedMs)

        // The process ends: its memory goes, the platform ends the work and puts it back in its queue.
        app.endProcess()
        processEnds(id)
        awaitState(WorkInfo.State.ENQUEUED)
        val sent = app.http.sent.size
        pass(5)
        assertEquals("nothing is fetched while no process runs the work", sent, app.http.sent.size)

        // The platform starts the work again: the worker builds the graph of the new process.
        driver.setAllConstraintsMet(id)
        awaitState(WorkInfo.State.RUNNING)
        pass(120)
        val done = record(region.id)
        assertNotNull(done.completedMs)
        assertEquals(done.tilesTotal, done.tilesDone)
        awaitState(WorkInfo.State.SUCCEEDED)
        val urls = app.http.urls()
        for (t in app.graph.regions.tiles(region.id)) {
            val url = if (t.kind == TileKind.MAP) MapTiles.url(t.key) else ElevationStore.url(t.key)
            assertEquals("no tile is fetched twice: $url", 1, urls.count { it == url })
        }
    }

    @Test
    fun aWorkWithNothingLeftSucceedsAtOnce() {
        app.graph.platform.work.ensureDownloadWork()
        until("the work is scheduled") { works().isNotEmpty() }
        val driver = WorkManagerTestInitHelper.getTestDriver(app)!!
        driver.setAllConstraintsMet(works().single().id)
        awaitState(WorkInfo.State.SUCCEEDED)
    }

    // --- the foreground job ------------------------------------------------------------------------------------

    private fun worker(): DownloadWorker = TestListenableWorkerBuilder.from(app, DownloadWorker::class.java).build()

    private class Answered(private val failure: Throwable?) : ListenableFuture<Void> {
        override fun cancel(mayInterruptIfRunning: Boolean) = false

        override fun isCancelled() = false

        override fun isDone() = true

        override fun get(): Void? = if (failure == null) null else throw ExecutionException(failure)

        override fun get(timeout: Long, unit: TimeUnit): Void? = get()

        override fun addListener(listener: Runnable, executor: Executor) = executor.execute(listener)
    }

    @Test
    fun whereThePlatformRefusesTheForegroundJobTheDownloadGoesOnWithoutTheNotification() {
        val region = startWithRegion()
        val worker = worker()
        val asked = ArrayList<ForegroundInfo>()
        worker.foreground = {
            asked.add(it)
            Answered(IllegalStateException("startForegroundService() not allowed"))
        }
        worker.foregroundRuns = { false }
        val result = worker.startWork()
        idle()
        // A second start would not reach the platform: WorkManager would only post the notification.
        Robolectric.buildActivity(ComponentActivity::class.java).setup()
        pass(120)
        assertNotNull(record(region.id).completedMs)
        assertTrue(result.isDone)
        assertEquals(ListenableWorker.Result.success(), result.get())
        assertEquals("asked once, then never again", 1, asked.size)
        val notifications = shadowOf(app.getSystemService(NotificationManager::class.java)).allNotifications
        assertEquals("no notification of the app's own", emptyList<Notification>(), notifications)
    }

    @Test
    fun aForegroundJobThatThePlatformIgnoresGetsNoUpdates() {
        val region = startWithRegion()
        val worker = worker()
        var asked = 0
        worker.foreground = {
            asked++
            Answered(null)
        }
        worker.foregroundRuns = { false }
        worker.startWork()
        pass(120)
        assertNotNull(record(region.id).completedMs)
        assertEquals("an update would be posted as an ordinary notification (app op START_FOREGROUND ignored)", 1, asked)
    }

    @Test
    fun afterARestartOfTheDeviceNoNotificationStaysAndTheForegroundJobStartsWhenTheAppIsOpened() {
        startWithRegion()
        val worker = worker()
        val manager = app.getSystemService(NotificationManager::class.java)
        var allowed = false
        val shown = ArrayList<Int>()
        // Android 15 refuses a data-sync job that started from the boot only inside WorkManager's service,
        // which logs it and posts the notification as an ordinary one: the update succeeds.
        worker.foreground = {
            shown.add(it.notification.extras.getInt(Notification.EXTRA_PROGRESS))
            manager.notify(DownloadNotification.ID, it.notification)
            Answered(null)
        }
        worker.foregroundRuns = { allowed && shown.size > 1 }
        shadowOf(app).grantPermissions(Manifest.permission.POST_NOTIFICATIONS)
        worker.startWork()
        idle()
        assertEquals(listOf(0), shown)
        worker.showProgress(71)
        assertEquals("the ordinary notification is taken back", emptyList<Notification>(), shadowOf(manager).allNotifications)
        worker.showProgress(99)
        assertEquals(listOf(0), shown)

        allowed = true
        val activity = Robolectric.buildActivity(ComponentActivity::class.java).setup()
        assertEquals("the app is in front: the job starts with the latest progress", listOf(0, 99), shown)
        activity.pause().resume()
        assertEquals("it runs: nothing to start again", listOf(0, 99), shown)
    }

    @Test
    fun theNotificationFollowsTheProgressWhileTheForegroundJobRuns() {
        val region = startWithRegion()
        val worker = worker()
        val shown = ArrayList<Int>()
        worker.foreground = {
            shown.add(it.notification.extras.getInt(Notification.EXTRA_PROGRESS))
            Answered(null)
        }
        worker.foregroundRuns = { true }
        // Progress no faster than the platform takes updates: a second of real time between readings.
        var real = 0.0
        worker.realMs = {
            real += 1_000.0
            real
        }
        worker.startWork()
        pass(120)
        assertNotNull(record(region.id).completedMs)
        assertEquals(0, shown.first())
        assertEquals(99, shown.last())
        assertEquals("each change once", shown.distinct(), shown)
        assertTrue(shown.size > 10)
    }

    @Test
    fun aBurstOfProgressGivesNoMoreUpdatesThanThePlatformTakesAndTheLatestFollows() {
        startWithRegion()
        val worker = worker()
        val shown = ArrayList<Int>()
        val rate = UpdateRate(5.0)
        var real = 0.0
        worker.realMs = { real }
        worker.foreground = {
            // The platform drops an update above 5 a second (Android's estimate); none may come.
            assertTrue("an update the platform would drop, after $shown", rate.allows(real))
            rate.posted(real)
            shown.add(it.notification.extras.getInt(Notification.EXTRA_PROGRESS))
            Answered(null)
        }
        worker.foregroundRuns = { true }
        worker.startWork()
        idle()
        assertEquals(listOf(0), shown)
        // A burst at one instant of real time: the first updates pass, the rest is held back.
        for (p in 1..30) worker.showProgress(p)
        idle()
        val given = shown.size
        assertTrue("some pass, then the platform's limit holds: $shown", given in 2..10)
        assertTrue(shown.last() < 30)
        // 1 s later on the app's clock, the latest percentage is shown once the limit allows in real time.
        real += 1_000.0
        app.clock.advance(1_000) { app.tasks.runAll() }
        idle()
        assertEquals(30, shown.last())
        assertEquals(given + 1, shown.size)
        // Nothing more while nothing changes.
        real += 5_000.0
        app.clock.advance(5_000) { app.tasks.runAll() }
        idle()
        assertEquals(given + 1, shown.size)
    }

    @Test
    fun theUpdateRateFollowsThePlatformsEstimate() {
        val rate = UpdateRate(5.0)
        assertTrue(rate.allows(0.0))
        rate.posted(0.0)
        // From a generous mean of 1000 s, a few quick updates pass.
        var t = 0.0
        var quick = 0
        while (rate.allows(t)) {
            rate.posted(t)
            quick++
            t += 1.0
        }
        assertTrue("quick updates passed: $quick", quick in 3..10)
        val wait = rate.waitMs(t)
        assertTrue(wait > 0)
        assertFalse(rate.allows(t + wait - 2))
        assertTrue(rate.allows(t + wait))
        // Updates a second apart always pass, and keep passing.
        val slow = UpdateRate(4.0)
        repeat(20) { slow.posted(it * 1_000.0) }
        assertTrue(slow.allows(20_000.0))
        assertEquals(0L, slow.waitMs(20_000.0))
    }

    @Test
    fun theProgressIsShownAgainWhenTheAppMayNotifyAfterThePermissionDialog() {
        startWithRegion()
        val worker = worker()
        val shown = ArrayList<Int>()
        worker.foreground = {
            shown.add(it.notification.extras.getInt(Notification.EXTRA_PROGRESS))
            Answered(null)
        }
        worker.foregroundRuns = { true }
        // Not answered: the progress stays at 0 %.
        worker.startWork()
        idle()
        assertEquals(listOf(0), shown)
        val activity = Robolectric.buildActivity(ComponentActivity::class.java).setup()
        assertEquals("not allowed yet: nothing to show again", listOf(0), shown)
        shadowOf(app).grantPermissions(Manifest.permission.POST_NOTIFICATIONS)
        activity.pause().resume()
        assertEquals("allowed now: shown again (D8 6)", listOf(0, 0), shown)
        activity.pause().resume()
        assertEquals("once", listOf(0, 0), shown)
    }

    @Test
    fun aStoppedWorkerEndsTheRunAndShowsNothingMore() {
        startWithRegion()
        val worker = worker()
        var asked = 0
        worker.foreground = {
            asked++
            Answered(null)
        }
        worker.foregroundRuns = { true }
        val result = worker.startWork()
        pass(2)
        worker.stop(WorkInfo.STOP_REASON_CONSTRAINT_CONNECTIVITY)
        idle()
        val sent = app.http.sent.size
        val shown = asked
        pass(20)
        assertEquals(sent, app.http.sent.size)
        assertEquals(shown, asked)
        assertFalse("a stop is no result", result.isDone)
    }

    // --- the notification (D8 8) ---------------------------------------------------------------------------------

    @Test
    fun theNotificationIsThatOfD88() {
        val context: Context = app
        val n = DownloadNotification(context).notification(42)
        assertEquals("Downloading offline map", n.extras.getCharSequence(Notification.EXTRA_TITLE).toString())
        assertEquals("42 %", n.extras.getCharSequence(Notification.EXTRA_TEXT).toString())
        assertEquals(100, n.extras.getInt(Notification.EXTRA_PROGRESS_MAX))
        assertEquals(42, n.extras.getInt(Notification.EXTRA_PROGRESS))
        assertFalse(n.extras.getBoolean(Notification.EXTRA_PROGRESS_INDETERMINATE))
        assertTrue("ongoing", n.flags and Notification.FLAG_ONGOING_EVENT != 0)
        assertTrue("silent after the first", n.flags and Notification.FLAG_ONLY_ALERT_ONCE != 0)
        assertNull(n.fullScreenIntent)

        val channel = app.getSystemService(NotificationManager::class.java).getNotificationChannel(n.channelId)
        assertEquals("Offline downloads", channel.name.toString())
        assertEquals(NotificationManager.IMPORTANCE_LOW, channel.importance)
        assertNull(channel.sound)
        assertFalse(channel.shouldVibrate())

        val tap = shadowOf(n.contentIntent).savedIntent
        assertEquals(MainActivity::class.java.name, tap.component!!.className)
        assertEquals(MainActivity.PAGE_OFFLINE_MAPS, tap.getStringExtra(MainActivity.EXTRA_PAGE))
        assertTrue(shadowOf(n.contentIntent).isActivity)

        val info = DownloadNotification(context).foregroundInfo(7)
        assertEquals(ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC, info.foregroundServiceType)
        assertEquals("7 %", info.notification.extras.getCharSequence(Notification.EXTRA_TEXT).toString())
    }
}
