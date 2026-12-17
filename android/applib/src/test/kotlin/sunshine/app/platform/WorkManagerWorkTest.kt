package sunshine.app.platform

import android.content.Context
import android.content.Intent
import android.os.Looper
import androidx.test.core.app.ApplicationProvider
import androidx.work.Configuration
import androidx.work.NetworkType
import androidx.work.WorkInfo
import androidx.work.WorkManager
import androidx.work.testing.SynchronousExecutor
import androidx.work.testing.WorkManagerTestInitHelper
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.Shadows.shadowOf

/** The region downloads' work as WorkManager holds it (ANDROID-3, KEEP-3; design D1). */
@RunWith(RobolectricTestRunner::class)
class WorkManagerWorkTest {
    private val context: Context = ApplicationProvider.getApplicationContext()
    private lateinit var work: WorkManagerWork

    @Before
    fun testMode() {
        val configuration = Configuration.Builder()
            .setExecutor(SynchronousExecutor())
            .setTaskExecutor(SynchronousExecutor())
            .build()
        WorkManagerTestInitHelper.initializeTestWorkManager(context, configuration)
        work = WorkManagerWork(context)
    }

    private fun works(): List<WorkInfo> = WorkManager.getInstance(context).getWorkInfosForUniqueWork(WorkManagerWork.WORK_NAME).get()

    @Test
    fun ensuringKeepsOneWorkWithTheConstraintsOfTheDownloads() {
        work.ensureDownloadWork()
        work.ensureDownloadWork()
        val info = works().single()
        assertEquals(WorkInfo.State.ENQUEUED, info.state)
        assertEquals("a network with validated internet access (ANDROID-3)", NetworkType.CONNECTED, info.constraints.requiredNetworkType)
        assertTrue("storage not low (KEEP-3)", info.constraints.requiresStorageNotLow())
        assertTrue(info.tags.contains(WorkManagerWork.WORKER))
        assertTrue(info.tags.contains(WorkManagerWork.WORK_NAME))
    }

    @Test
    fun queueingForANewRegionAddsAWorkAfterTheOneThatWaits() {
        work.ensureDownloadWork()
        work.queueDownloadWork()
        val states = works().map { it.state }.sorted()
        assertEquals(listOf(WorkInfo.State.ENQUEUED, WorkInfo.State.BLOCKED), states)
    }

    @Test
    fun cancellingEndsTheWork() {
        work.ensureDownloadWork()
        work.cancelDownloadWork()
        assertEquals(WorkInfo.State.CANCELLED, works().single().state)
        work.ensureDownloadWork()
        assertTrue(works().any { it.state == WorkInfo.State.ENQUEUED })
    }

    @Test
    @Suppress("DEPRECATION")
    fun storageIsLowAsThePlatformsLastBroadcastSays() {
        assertFalse(work.storageLow())
        context.sendStickyBroadcast(Intent(Intent.ACTION_DEVICE_STORAGE_LOW))
        shadowOf(Looper.getMainLooper()).idle()
        assertTrue(work.storageLow())
        context.removeStickyBroadcast(Intent(Intent.ACTION_DEVICE_STORAGE_LOW))
        context.sendStickyBroadcast(Intent(Intent.ACTION_DEVICE_STORAGE_OK))
        shadowOf(Looper.getMainLooper()).idle()
        assertFalse(work.storageLow())
        context.removeStickyBroadcast(Intent(Intent.ACTION_DEVICE_STORAGE_OK))
        context.sendStickyBroadcast(Intent(Intent.ACTION_DEVICE_STORAGE_LOW))
        shadowOf(Looper.getMainLooper()).idle()
        assertTrue(work.storageLow())
    }

    @Test
    @Suppress("DEPRECATION")
    fun eachChangeOfStorageIsToldOnTheMainThreadUntilTheListeningEnds() {
        val told = ArrayList<Boolean>()
        val listening = work.onStorageChange {
            assertEquals(Looper.getMainLooper(), Looper.myLooper())
            told.add(work.storageLow())
        }
        context.sendStickyBroadcast(Intent(Intent.ACTION_DEVICE_STORAGE_LOW))
        shadowOf(Looper.getMainLooper()).idle()
        context.sendBroadcast(Intent(Intent.ACTION_DEVICE_STORAGE_LOW))
        shadowOf(Looper.getMainLooper()).idle()
        context.removeStickyBroadcast(Intent(Intent.ACTION_DEVICE_STORAGE_LOW))
        context.sendStickyBroadcast(Intent(Intent.ACTION_DEVICE_STORAGE_OK))
        shadowOf(Looper.getMainLooper()).idle()
        assertEquals("a change each, a repeated state is no change", listOf(true, false), told)
        listening.cancel()
        context.removeStickyBroadcast(Intent(Intent.ACTION_DEVICE_STORAGE_OK))
        context.sendStickyBroadcast(Intent(Intent.ACTION_DEVICE_STORAGE_LOW))
        shadowOf(Looper.getMainLooper()).idle()
        assertEquals(listOf(true, false), told)
        context.removeStickyBroadcast(Intent(Intent.ACTION_DEVICE_STORAGE_LOW))
    }

    @Test
    @Suppress("DEPRECATION")
    fun aStartWhileStorageIsLowReadsTheStickyBroadcast() {
        context.sendStickyBroadcast(Intent(Intent.ACTION_DEVICE_STORAGE_LOW))
        shadowOf(Looper.getMainLooper()).idle()
        val started = WorkManagerWork(context)
        shadowOf(Looper.getMainLooper()).idle()
        assertTrue(started.storageLow())
    }
}
