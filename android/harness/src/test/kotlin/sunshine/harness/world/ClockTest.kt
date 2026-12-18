package sunshine.harness.world

import java.time.LocalDate
import java.time.LocalTime
import java.time.ZoneId
import java.time.ZoneOffset
import java.time.ZonedDateTime
import org.junit.Assert.assertEquals
import org.junit.Assert.assertThrows
import org.junit.Test
import sunshine.harness.run.DateTime
import sunshine.harness.run.WallTime

/** S, the start and the device's zone (STEPS.md 3.2, 4.1, 6.1). */
class ClockTest {
    private val zurich = ZoneId.of("Europe/Zurich")

    private fun at(date: String, h: Int, m: Int, offset: ZoneOffset? = null) =
        DateTime(LocalDate.parse(date), WallTime(LocalTime.of(h, m), offset, false))

    @Test
    fun startsAtTheDefaultInZurich() {
        val clock = WorldClock()
        assertEquals(ZonedDateTime.of(2025, 12, 21, 12, 0, 0, 0, zurich).toInstant().toEpochMilli(), clock.startMs)
        assertEquals(clock.startMs, clock.s.nowMs())
        assertEquals(zurich, clock.deviceZone)
    }

    @Test
    fun step1And2InEitherOrderGiveTheSameStart() {
        val ny = ZoneId.of("America/New_York")
        val a = WorldClock().apply {
            setStart(at("2025-06-21", 8, 0))
            setDeviceZone(ny)
        }
        val b = WorldClock().apply {
            setDeviceZone(ny)
            setStart(at("2025-06-21", 8, 0))
        }
        val expected = ZonedDateTime.of(2025, 6, 21, 8, 0, 0, 0, ny).toInstant().toEpochMilli()
        assertEquals(expected, a.startMs)
        assertEquals(expected, b.startMs)
        assertEquals(expected, a.s.nowMs())
    }

    @Test
    fun aTimeWithoutOffsetMustOccurExactlyOnce() {
        val skipped =
            assertThrows(IllegalArgumentException::class.java) {
                WallClock.resolve(LocalDate.of(2025, 3, 30), WallTime(LocalTime.of(2, 30), null, false), zurich)
            }
        assertEquals(
            "2025-03-30 02:30 occurs never in Europe/Zurich: a time without a UTC offset must occur exactly once (STEPS.md 3.2)",
            skipped.message
        )
        val twice =
            assertThrows(IllegalArgumentException::class.java) {
                WallClock.resolve(LocalDate.of(2025, 10, 26), WallTime(LocalTime.of(2, 30), null, false), zurich)
            }
        assertEquals(
            "2025-10-26 02:30 occurs 2 times in Europe/Zurich: a time without a UTC offset must occur exactly once (STEPS.md 3.2)",
            twice.message
        )
        // With its offset, a repeated time is one instant.
        val first = WallClock.resolve(LocalDate.of(2025, 10, 26), WallTime(LocalTime.of(2, 30), ZoneOffset.ofHours(2), false), zurich)
        val second = WallClock.resolve(LocalDate.of(2025, 10, 26), WallTime(LocalTime.of(2, 30), ZoneOffset.ofHours(1), false), zurich)
        assertEquals(3_600_000L, second - first)
    }

    @Test
    fun theStartCannotBeSetAfterTheLaunchOrOnceSHasMoved() {
        val launched = WorldClock().apply { launched = true }
        assertEquals(
            "the current time can be set only before the first launch",
            assertThrows(IllegalStateException::class.java) { launched.setStart(at("2025-06-21", 8, 0)) }.message
        )
        val moved = WorldClock()
        moved.s.advanceTo(moved.s.nowMs() + 1_000)
        assertThrows(IllegalStateException::class.java) { moved.setStart(at("2025-06-21", 8, 0)) }
    }
}
