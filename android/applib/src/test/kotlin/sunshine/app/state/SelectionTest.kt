package sunshine.app.state

import android.content.Context
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.snapshots.Snapshot
import androidx.test.core.app.ApplicationProvider
import java.time.LocalDate
import java.time.LocalDateTime
import java.time.OffsetDateTime
import java.time.ZoneId
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import sunshine.app.data.Resolution
import sunshine.app.data.Settings
import sunshine.app.data.ShadeResolution
import sunshine.app.data.StoredSettings
import sunshine.app.engine.ManualTasks
import sunshine.app.platform.Cancellable
import sunshine.app.platform.Clock
import sunshine.app.platform.MonotonicStopwatch
import sunshine.app.platform.Platform
import sunshine.app.platform.RealPlatform
import sunshine.app.platform.Stopwatch
import sunshine.app.platform.Tasks
import sunshine.core.MINUTE_MS

/**
 * The selected time and day (CLOCK-1 to CLOCK-4, INFO-4, INFO-5): the launch's minute, `Now`, the
 * pickers' wall-clock times on days with a clock change, the steps with the overlay `Off` and with
 * `Sun & shade`, the zone taken at a return, a launch told apart from a return, and the listeners.
 */
@RunWith(RobolectricTestRunner::class)
class SelectionTest {
    /** The device's clock with a zone that the test changes; the app takes it at [refreshZone]. Its timers fire at [advanceTo]. */
    private class ZoneClock(var now: Long, var deviceZone: ZoneId) : Clock {
        private var taken = deviceZone

        private class Timer(val due: Long, val label: String, val action: () -> Unit) {
            var cancelled = false
        }

        private val timers = ArrayList<Timer>()

        /** The labels of the timers not yet fired or cancelled, the earliest first. */
        fun pending(): List<String> = timers.filter { !it.cancelled }.sortedBy { it.due }.map { it.label }

        /** Moves the clock to [ms], firing each timer due by then at its instant, in order. */
        fun advanceTo(ms: Long) {
            while (true) {
                val next = timers.filter { !it.cancelled && it.due <= ms }.minByOrNull { it.due } ?: break
                timers.remove(next)
                now = maxOf(now, next.due)
                next.action()
            }
            now = ms
        }

        override fun nowMs(): Long = now

        override fun zone(): ZoneId = taken

        override fun refreshZone() {
            taken = deviceZone
        }

        override fun schedule(delayMs: Long, label: String, action: () -> Unit): Cancellable {
            val timer = Timer(now + delayMs.coerceAtLeast(0), label, action)
            timers.add(timer)
            return Cancellable {
                timer.cancelled = true
                timers.remove(timer)
            }
        }

        override fun stopwatch(): Stopwatch = MonotonicStopwatch()
    }

    private val context: Context = ApplicationProvider.getApplicationContext()
    private val zurich: ZoneId = ZoneId.of("Europe/Zurich")
    private val clock = ZoneClock(at("2025-12-21T12:00"), zurich)
    private val manual = ManualTasks()
    private val platform: Platform = object : Platform by RealPlatform(context) {
        override val clock: Clock = this@SelectionTest.clock
        override val tasks: Tasks = manual
    }
    private val made = ArrayList<Selection>()

    private val overlayOn = mutableStateOf(false)
    private val stored = mutableStateOf(StoredSettings())

    @After
    fun closeAll() = made.forEach { it.close() }

    /** A selection built now, as the graph builds it, in front, its step following [overlayOn] and [stored]. */
    private fun selection(): Selection {
        val settings = Settings(platform)
        val s = Selection(platform, CameraState(platform, settings, LocationState(platform)))
        made += s
        s.onForeground()
        s.follow(overlayOn, stored)
        return s
    }

    private fun at(local: String, zone: ZoneId = zurich): Long = LocalDateTime.parse(local).atZone(zone).toInstant().toEpochMilli()

    private fun atOffset(text: String): Long = OffsetDateTime.parse(text).toInstant().toEpochMilli()

    /** Lets the snapshot system tell its changes, then runs what the app posted to the main thread. */
    private fun settle() {
        Snapshot.sendApplyNotifications()
        manual.runPosts()
    }

    private fun assertInstant(expected: Long, s: Selection) =
        assertEquals("selected ${java.time.Instant.ofEpochMilli(s.instant.value)}", expected, s.instant.value)

    // --- INFO-4, CLOCK-2: the launch and Now ---------------------------------------------------

    @Test
    fun theLaunchSelectsTheCurrentTimeTruncatedToTheMinute() {
        clock.now = at("2025-12-21T12:03:40")
        val s = selection()
        assertInstant(at("2025-12-21T12:03"), s)
        assertEquals(LocalDate.of(2025, 12, 21), s.day.value.date)
        assertEquals(zurich, s.day.value.zone)
        assertEquals(at("2025-12-21T00:00"), s.day.value.startMs)
        assertEquals(at("2025-12-22T00:00"), s.day.value.endMs)
    }

    @Test
    fun theSelectedTimeDoesNotFollowTheClockUntilNow() {
        val s = selection()
        clock.now += 90_000
        assertInstant(at("2025-12-21T12:00"), s)
        s.now()
        assertInstant(at("2025-12-21T12:01"), s)
    }

    @Test
    fun nowAfterMidnightSelectsTheNewDate() {
        clock.now = at("2025-12-21T23:58:30")
        val s = selection()
        clock.now += 2 * 60_000
        s.now()
        assertInstant(at("2025-12-22T00:00"), s)
        assertEquals(LocalDate.of(2025, 12, 22), s.day.value.date)
    }

    @Test
    fun nowReturnsFromAnotherDateAndTime() {
        val s = selection()
        s.selectDate(LocalDate.of(2025, 6, 21))
        s.selectTime(8, 30)
        s.now()
        assertInstant(at("2025-12-21T12:00"), s)
    }

    // --- INFO-4, CLOCK-2: the pickers ------------------------------------------------------------

    @Test
    fun aDateKeepsTheWallClockTime() {
        clock.now = at("2025-12-21T08:05")
        val s = selection()
        s.selectDate(LocalDate.of(2026, 6, 21))
        assertInstant(at("2026-06-21T08:05"), s)
        s.selectDate(LocalDate.of(2000, 1, 1))
        assertInstant(at("2000-01-01T08:05"), s)
        s.selectDate(LocalDate.of(2100, 12, 31))
        assertInstant(at("2100-12-31T08:05"), s)
    }

    @Test
    fun aDateOnWhichTheKeptTimeIsSkippedMovesItForwardByTheGap() {
        clock.now = at("2025-03-29T02:30")
        val s = selection()
        s.selectDate(LocalDate.of(2025, 3, 30))
        assertInstant(atOffset("2025-03-30T03:30+02:00"), s)
    }

    @Test
    fun aDateOnWhichTheKeptTimeOccursTwiceTakesItsFirstOccurrence() {
        clock.now = at("2025-10-25T02:30")
        val s = selection()
        s.selectDate(LocalDate.of(2025, 10, 26))
        assertInstant(atOffset("2025-10-26T02:30+02:00"), s)
    }

    @Test
    fun theDateAlreadySelectedKeepsTheInstant() {
        clock.now = atOffset("2025-10-26T02:30+01:00")
        val s = selection()
        s.selectDate(LocalDate.of(2025, 10, 26))
        assertInstant(atOffset("2025-10-26T02:30+01:00"), s)
    }

    @Test
    fun aTimeIsSetOnTheSelectedDate() {
        val s = selection()
        s.selectDate(LocalDate.of(2025, 6, 21))
        s.selectTime(15, 47)
        assertInstant(at("2025-06-21T15:47"), s)
        assertEquals(LocalDate.of(2025, 6, 21), s.day.value.date)
    }

    @Test
    fun aTimeInTheSkippedHourMovesForwardByTheGap() {
        clock.now = at("2025-03-30T12:00")
        val s = selection()
        s.selectTime(2, 30)
        assertInstant(atOffset("2025-03-30T03:30+02:00"), s)
    }

    @Test
    fun aChangedTimeThatOccursTwiceMeansItsFirstOccurrence() {
        clock.now = atOffset("2025-10-26T02:30+01:00")
        val s = selection()
        s.selectTime(2, 30)
        assertInstant(atOffset("2025-10-26T02:30+01:00"), s)
        s.selectTime(2, 40)
        assertInstant(atOffset("2025-10-26T02:40+02:00"), s)
        s.selectTime(12, 0)
        s.selectTime(2, 30)
        assertInstant(atOffset("2025-10-26T02:30+02:00"), s)
    }

    // --- CLOCK-3, CLOCK-4, INFO-5: the day and its steps ----------------------------------------------

    @Test
    fun theDaysWithAClockChangeHaveTheirLengthsAndSteps() {
        clock.now = at("2025-03-30T12:00")
        val s = selection()
        assertEquals(23 * 60 * MINUTE_MS, s.day.value.endMs - s.day.value.startMs)
        assertEquals(276, s.steps.value.size)
        s.selectDate(LocalDate.of(2025, 10, 26))
        assertEquals(25 * 60 * MINUTE_MS, s.day.value.endMs - s.day.value.startMs)
        assertEquals(300, s.steps.value.size)
        s.selectDate(LocalDate.of(2025, 12, 21))
        assertEquals(288, s.steps.value.size)
        assertEquals(s.day.value.startMs, s.steps.value.first())
        assertEquals(s.day.value.startMs + 287 * 5 * MINUTE_MS, s.steps.value.last())
    }

    @Test
    fun theStepIsFiveMinutesWithOffAndTheResolutionsWithSunAndShade() {
        stored.value = StoredSettings(shadeResolution = ShadeResolution.FAST)
        val s = selection()
        assertEquals(5, s.stepMinutes.value)
        assertFalse(s.onSteps.value)
        overlayOn.value = true
        assertEquals(10, s.stepMinutes.value)
        assertTrue(s.onSteps.value)
        assertEquals(144, s.steps.value.size)
        stored.value = StoredSettings(shadeResolution = ShadeResolution.CUSTOM, customResolution = Resolution(8, 30))
        assertEquals(48, s.steps.value.size)
        overlayOn.value = false
        assertEquals(288, s.steps.value.size)
    }

    @Test
    fun sunAndShadeMovesATimeBetweenStepsToTheNearestAndItStaysThereAfterOff() {
        val s = selection()
        s.selectTime(12, 2)
        overlayOn.value = true
        assertInstant(at("2025-12-21T12:00"), s)
        settle()
        overlayOn.value = false
        settle()
        assertInstant(at("2025-12-21T12:00"), s)
        s.selectTime(12, 3)
        assertInstant(at("2025-12-21T12:03"), s)
        overlayOn.value = true
        assertInstant(at("2025-12-21T12:05"), s)
    }

    @Test
    fun anExactHalfGoesToTheLaterStepAndATimeAfterTheLastStepToTheLast() {
        stored.value = StoredSettings(shadeResolution = ShadeResolution.FAST)
        overlayOn.value = true
        val s = selection()
        s.selectTime(12, 4)
        assertInstant(at("2025-12-21T12:00"), s)
        s.selectTime(12, 5)
        assertInstant(at("2025-12-21T12:10"), s)
        s.selectTime(23, 57)
        assertInstant(at("2025-12-21T23:50"), s)
        s.select(at("2025-12-21T12:07"))
        assertInstant(at("2025-12-21T12:10"), s)
    }

    @Test
    fun nowWithSunAndShadeSelectsTheNearestStep() {
        overlayOn.value = true
        val s = selection()
        clock.now += 7 * 60_000
        s.now()
        assertInstant(at("2025-12-21T12:05"), s)
    }

    @Test
    fun aCoarserResolutionKeepsTheSelectedTimeOnAStep() {
        overlayOn.value = true
        val s = selection()
        s.selectTime(12, 5)
        assertInstant(at("2025-12-21T12:05"), s)
        stored.value = StoredSettings(shadeResolution = ShadeResolution.FAST)
        assertInstant(at("2025-12-21T12:10"), s)
        settle()
        overlayOn.value = false
        settle()
        assertInstant(at("2025-12-21T12:10"), s)
    }

    @Test
    fun stepsAndRoundingGoByRealTimeOnADayWithAClockChangeOfHalfAnHour() {
        val lordHowe = ZoneId.of("Australia/Lord_Howe")
        clock.deviceZone = lordHowe
        clock.refreshZone()
        clock.now = at("2025-10-05T12:00", lordHowe)
        stored.value = StoredSettings(shadeResolution = ShadeResolution.CUSTOM, customResolution = Resolution(2, 20))
        val s = selection()
        overlayOn.value = true
        assertEquals(71, s.steps.value.size)
        assertInstant(at("2025-10-05T12:10", lordHowe), s)
    }

    // --- CLOCK-1: the zone ---------------------------------------------------------------------------

    @Test
    fun aChangeOfZoneTakesEffectAtTheReturnAndKeepsTheInstant() {
        val s = selection()
        val noon = s.instant.value
        clock.deviceZone = ZoneId.of("America/New_York")
        assertEquals(zurich, s.day.value.zone)
        s.onBackground()
        s.onForeground()
        assertEquals(ZoneId.of("America/New_York"), s.zone.value)
        assertEquals(noon, s.instant.value)
        assertEquals(ZoneId.of("America/New_York"), s.day.value.zone)
        assertEquals(at("2025-12-21T00:00", ZoneId.of("America/New_York")), s.day.value.startMs)
    }

    @Test
    fun aChangeOfZoneTakesEffectAtTheNextLaunch() {
        selection()
        clock.deviceZone = ZoneId.of("America/New_York")
        clock.refreshZone()
        val next = selection()
        assertEquals(ZoneId.of("America/New_York"), next.day.value.zone)
        assertInstant(at("2025-12-21T06:00", ZoneId.of("America/New_York")), next)
    }

    // --- INFO-4: the current year ------------------------------------------------------------------

    @Test
    fun theCurrentYearChangesAtNewYearWhileTheAppStaysInFront() {
        clock.now = at("2025-12-31T23:59")
        val s = selection()
        assertEquals(2025, s.currentYear.value)
        clock.advanceTo(at("2025-12-31T23:59:59"))
        assertEquals(2025, s.currentYear.value)
        clock.advanceTo(at("2026-01-01T00:00"))
        assertEquals(2026, s.currentYear.value)
        clock.advanceTo(at("2027-01-01T00:00"))
        assertEquals("and at each New Year after it", 2027, s.currentYear.value)
        assertEquals(listOf("selection: the year ends"), clock.pending())
    }

    @Test
    fun inTheBackgroundNoTimerWaitsAndAReturnReadsTheYearInTheNewZone() {
        clock.now = at("2025-12-31T23:30")
        val s = selection()
        s.onBackground()
        assertEquals(emptyList<String>(), clock.pending())
        clock.advanceTo(at("2026-01-01T00:30"))
        assertEquals(2025, s.currentYear.value)
        s.onForeground()
        assertEquals(2026, s.currentYear.value)

        // New Year's Eve in Zurich is already the next year in Tokyo: the year is the app's zone's.
        val t = selection()
        clock.now = at("2026-12-31T20:00")
        clock.deviceZone = ZoneId.of("Asia/Tokyo")
        t.onBackground()
        t.onForeground()
        assertEquals(2027, t.currentYear.value)
    }

    @Test
    fun aClosedSelectionLeavesNoTimer() {
        val s = selection()
        assertEquals(listOf("selection: the year ends"), clock.pending())
        s.close()
        assertEquals(emptyList<String>(), clock.pending())
    }

    // --- VIEW-4, VIEW-5: a launch and a return ----------------------------------------------------------

    @Test
    fun theFirstShowingInAnActivityIsALaunchWhichSelectsTheCurrentTime() {
        val s = selection()
        val first = Any()
        s.shownIn(first)
        s.selectTime(15, 0)
        s.shownIn(first)
        assertInstant(at("2025-12-21T15:00"), s)

        clock.now += 60 * 60_000
        s.onBackground()
        s.onForeground()
        assertInstant(at("2025-12-21T15:00"), s)
        s.shownIn(Any())
        assertInstant(at("2025-12-21T13:00"), s)
    }

    @Test
    fun aRestoredActivitysTimeIsNoLaunch() {
        val s = selection()
        s.shownIn(Any())
        s.onBackground()
        // The platform restores the activity: its saved time comes back before it is in front.
        s.select(at("2025-12-21T09:15"))
        s.onForeground()
        clock.now += 60 * 60_000
        s.shownIn(Any())
        assertInstant(at("2025-12-21T09:15"), s)
        // The next activity without a restore is a launch again.
        s.shownIn(Any())
        assertInstant(at("2025-12-21T13:00"), s)
    }

    @Test
    fun aRestoreIntoANewProcessIsNoLaunch() {
        val settings = Settings(platform)
        val s = Selection(platform, CameraState(platform, settings, LocationState(platform)))
        made += s
        s.select(at("2025-12-20T18:40"))
        clock.now += 60 * 60_000
        s.onForeground()
        s.shownIn(Any())
        assertInstant(at("2025-12-20T18:40"), s)
        assertEquals(LocalDate.of(2025, 12, 20), s.day.value.date)
    }

    // --- The listeners ----------------------------------------------------------------------------------

    @Test
    fun theListenersHearEachChangeOnce() {
        val s = selection()
        var heard = 0
        val listening = s.listen { heard++ }
        s.selectTime(13, 0)
        assertEquals(1, heard)
        s.selectTime(13, 0)
        s.select(at("2025-12-21T13:00"))
        assertEquals(1, heard)
        overlayOn.value = true
        settle()
        assertEquals("the step did not move the time", 1, heard)
        s.selectTime(13, 5)
        assertEquals(2, heard)
        s.selectTime(13, 6)
        assertEquals("the time went back to its step", 2, heard)
        stored.value = StoredSettings(shadeResolution = ShadeResolution.FAST)
        settle()
        assertEquals("the coarser step moved the time", 3, heard)
        assertInstant(at("2025-12-21T13:10"), s)
        listening.cancel()
        s.now()
        assertEquals(3, heard)
    }

    @Test
    fun aClosedSelectionChangesNothing() {
        val s = selection()
        var heard = 0
        s.listen { heard++ }
        s.close()
        s.selectTime(13, 0)
        s.now()
        assertInstant(at("2025-12-21T12:00"), s)
        assertEquals(0, heard)
    }
}
