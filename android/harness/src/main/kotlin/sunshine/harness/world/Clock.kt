package sunshine.harness.world

import java.time.LocalDate
import java.time.LocalDateTime
import java.time.LocalTime
import java.time.ZoneId
import sunshine.harness.app.SimulatedClock
import sunshine.harness.run.DateTime
import sunshine.harness.run.InstantSpec
import sunshine.harness.run.JsonObject
import sunshine.harness.run.WallTime

/**
 * The world's clock (STEPS.md 4.1, 5.1, 6.1): S, the device's time zone, and the scenario's start.
 *
 * - S starts at `2025-12-21 12:00:00` in the zone the app will start in, or at the time that step 1
 *   sets. Before the first launch and before S has moved, a change of the device's zone (step 2)
 *   resolves that wall-clock time again in the new zone, so that steps 1 and 2 may come in either
 *   order (6.1).
 * - The device's zone is `Europe/Zurich` by default. The app reads its zone through S
 *   ([SimulatedClock.zone]), which keeps the zone it started with until it next returns to the
 *   front or is launched again (CLOCK-1): the harness calls [SimulatedClock.refreshZone] then.
 * - Times of the steps are resolved here: an elapsed time from the scenario's start, a date and
 *   time in the app's zone that must occur exactly once (3.2), or at a given UTC offset.
 */
class WorldClock {
    /** The device's time zone (step 2 changes it). */
    @Volatile var deviceZone: ZoneId = WallClock.DEFAULT_ZONE
        private set

    /** S. Nothing fires by itself (design D5.3). */
    val s: SimulatedClock = SimulatedClock(WallClock.resolveStart(WallClock.DEFAULT_START, WallClock.DEFAULT_ZONE)) { deviceZone }

    /** The wall-clock time of the scenario's start, as step 1 or the default gives it. */
    private var startWall: DateTime = WallClock.DEFAULT_START

    /** The scenario's start: the value of S when it begins (5.1). */
    @Volatile var startMs: Long = s.nowMs()
        private set

    /** True once the app has been launched in this scenario. */
    @Volatile var launched: Boolean = false

    /** True once S has moved from the scenario's start. */
    val moved: Boolean get() = s.nowMs() != startMs

    /**
     * What a real end of the app's process carries of the clock to the next phase (change
     * `emulator-real-ends`): S, the app's zone, the device's zone, the scenario's start, whether the
     * app was launched. Its timers are the app's and the servers' of the ended process: none is
     * carried. Before the first launch a start that step 1 set is not carried (it is read again in
     * the device's zone by step 2): it fails by name.
     */
    fun carry(): Map<String, Any?> {
        if (!launched && startWall !== WallClock.DEFAULT_START) {
            throw IllegalStateException("the scenario's start set before the first launch")
        }
        return linkedMapOf(
            "s" to s.nowMs(),
            "appZone" to s.zone().id,
            "deviceZone" to deviceZone.id,
            "startMs" to startMs,
            "launched" to launched
        )
    }

    /** The next phase takes up the clock that [carry] gave. */
    fun resume(carried: JsonObject) {
        deviceZone = ZoneId.of(carried.string("deviceZone"))
        s.set(carried.long("s"))
        s.restoreZone(ZoneId.of(carried.string("appZone")))
        startMs = carried.long("startMs")
        launched = carried.boolean("launched")
    }

    /** The zone in which times of the steps are read: the app's (CLOCK-1), before the first launch the device's. */
    fun appZone(): ZoneId = if (launched) s.zone() else deviceZone

    /**
     * Step 1: sets S, and so the scenario's start, to [at] in the zone the app will start in. Only
     * before the first launch and before S has moved; else it throws with the reason.
     */
    fun setStart(at: DateTime) {
        check(!launched) { "the current time can be set only before the first launch" }
        check(!moved) { "the current time can be set only before S has moved" }
        val ms = WallClock.resolveStart(at, deviceZone)
        s.set(ms)
        startWall = at
        startMs = ms
    }

    /**
     * Step 2 (package 08 calls it): the device's zone becomes [zone]. Before the first launch and
     * before S has moved, the scenario's start is read again in the new zone (6.1). The running app
     * keeps its zone until the harness refreshes it (step 56 or a launch).
     */
    fun setDeviceZone(zone: ZoneId) {
        deviceZone = zone
        if (!launched && !moved) {
            val ms = WallClock.resolveStart(startWall, zone)
            s.set(ms)
            startMs = ms
        }
    }

    /** The instant of a `{datetime}` in the app's zone (3.2). */
    fun resolve(at: DateTime): Long = WallClock.resolve(at.date, at.time, appZone())

    /** The instant of a `{time}` on [date] in the app's zone (3.2). */
    fun resolve(date: LocalDate, time: WallTime): Long = WallClock.resolve(date, time, appZone())

    /**
     * The instant of an `{instant}` (3.2): an elapsed time from the start, a date and time, or a
     * duration after a request; null for a request that has not been sent yet.
     */
    fun resolve(instant: InstantSpec, log: RequestLog): Long? = when (instant) {
        is InstantSpec.Elapsed -> startMs + instant.ms
        is InstantSpec.At -> resolve(instant.dateTime)
        is InstantSpec.After -> log.find(instant.request)?.let { it.sentMs + instant.ms }
    }
}

/**
 * Wall-clock times (STEPS.md 3.2, 4.1): the default zone and start, and the instant that a date
 * and time names in a zone.
 */
object WallClock {
    /** The default zone (STEPS.md 4.1). */
    val DEFAULT_ZONE: ZoneId = ZoneId.of("Europe/Zurich")

    /** The default start's wall-clock time (STEPS.md 4.1). */
    val DEFAULT_START = DateTime(LocalDate.of(2025, 12, 21), WallTime(LocalTime.NOON, null, true))

    fun resolveStart(at: DateTime, zone: ZoneId): Long = resolve(at.date, at.time, zone)

    /**
     * The instant at which the clock of [zone] shows [time] on [date]: with an offset, the
     * instant at that offset; without, the time must occur exactly once that day (3.2), else
     * it throws naming how often it occurs.
     */
    fun resolve(date: LocalDate, time: WallTime, zone: ZoneId): Long {
        val local = LocalDateTime.of(date, time.local)
        time.offset?.let { return local.toInstant(it).toEpochMilli() }
        val offsets = zone.rules.getValidOffsets(local)
        require(offsets.size == 1) {
            "$date ${time.local} occurs ${if (offsets.isEmpty()) "never" else "${offsets.size} times"} in $zone: " +
                "a time without a UTC offset must occur exactly once (STEPS.md 3.2)"
        }
        return local.toInstant(offsets[0]).toEpochMilli()
    }
}
