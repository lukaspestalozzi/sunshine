package sunshine.app.state

import androidx.compose.runtime.State
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.snapshots.ObserverHandle
import androidx.compose.runtime.snapshots.Snapshot
import java.lang.ref.WeakReference
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import sunshine.app.data.AppService
import sunshine.app.data.StoredSettings
import sunshine.app.engine.SelectionInput
import sunshine.app.platform.Cancellable
import sunshine.app.platform.Platform
import sunshine.core.Day
import sunshine.core.MINUTE_MS
import sunshine.core.dayOf
import sunshine.core.nearestStep
import sunshine.core.nextYearStartMs
import sunshine.core.resolveWallClock
import sunshine.core.steps
import sunshine.core.yearAt

/**
 * The selected time and day (CLOCK-1 to CLOCK-4, INFO-4, INFO-5).
 *
 * - **The selected time** is one instant, to the minute (CLOCK-2). At a launch and after `Now` it
 *   is the current time of the app's clock S truncated to the minute; it does not follow the clock
 *   (INFO-4). A launch is the panel's first showing in an activity that the platform did not
 *   restore ([shownIn]); a return after the platform ended the app puts the saved time back
 *   through [select] before the activity is in front, and that is no launch (VIEW-4, ANDROID-3).
 * - **The zone** is the device's as it was when the app started or last returned to the front
 *   (CLOCK-1): a return takes the device's zone ([onForeground]); the selected time stays the same
 *   instant and the selected day is that instant's day in the new zone.
 * - **The selected day** is the day of CLOCK-3 that holds the selected time, in that zone.
 * - **The current year** in that zone, which the date chip leaves out (INFO-4), changes at New Year
 *   also while the app stays in front: a timer on the app's clock wakes then, while it is in front;
 *   a return reads the year again.
 * - **The step** is 5 min with the overlay `Off` and the resolution's step (OVL-9) with `Sun &
 *   shade` (INFO-5), once [follow] has named the overlay and the settings. While `Sun & shade` is
 *   selected, the selected time is always on a step of its day (CLOCK-4): every time selected then
 *   goes to the nearest step, and so does the selected time when `Sun & shade` is chosen or the
 *   resolution changes; the step it went to is then the selected time, also after `Off`.
 *
 * Every member is called on the main thread; the listeners of [listen] are called there, at once
 * after a change made through this class, and from a task posted to the main thread after a
 * change of the overlay's choice or of the resolution.
 */
class Selection(private val platform: Platform, @Suppress("unused") private val camera: CameraState) :
    SelectionInput,
    AppService {
    private val zoneNow = mutableStateOf(platform.clock.zone())
    private val chosen = mutableLongStateOf(truncated(platform.clock.nowMs()))
    private val stepSource = mutableStateOf<StepSource?>(null)
    private val yearNow = mutableIntStateOf(yearAt(platform.clock.nowMs(), zoneNow.value))
    private var yearTimer: Cancellable? = null

    /** The app's zone (CLOCK-1): the device's at the start or at the last return to the front. */
    val zone: State<ZoneId> = zoneNow

    /** The current year in the app's zone (INFO-4: the date chip shows the year only of another year). */
    val currentYear: State<Int> = yearNow

    override val instant: State<Long> = Computed {
        val t = chosen.longValue
        val step = overlayStep()
        if (step == null) t else nearestStep(dayOf(t, zoneNow.value), step, t)
    }

    override val day: State<Day> = Computed { dayOf(instant.value, zoneNow.value) }

    /** The step of the tape and of the strip in minutes: 5 with `Off`, the resolution's with `Sun & shade` (INFO-5). */
    val stepMinutes: State<Int> = Computed { overlayStep() ?: OFF_STEP_MINUTES }

    /** Whether the selected time is held on a step: while `Sun & shade` is selected (INFO-5). */
    val onSteps: State<Boolean> = Computed { overlayStep() != null }

    /** The starts of the selected day's steps (CLOCK-4), in order; the same array while day and step stay. */
    val steps: State<LongArray> = Computed { stepsOf(day.value, stepMinutes.value) }

    @Volatile private var stepsCache: StepsOf? = null

    private val listeners = ArrayList<() -> Unit>()

    @Volatile private var notifiedInstant = instant.value

    @Volatile private var notifiedDay = day.value

    @Volatile private var settlePosted = false

    @Volatile private var closed = false

    private var inFront = false
    private var restored = false
    private var host: WeakReference<Any>? = null

    /** A change of the overlay's choice or of the resolution moves the selected time to a step. */
    private val observer: ObserverHandle =
        Snapshot.registerApplyObserver { _, _ ->
            if (!closed && !settlePosted && unsettled()) {
                settlePosted = true
                platform.tasks.post("selection: settle") {
                    settlePosted = false
                    if (!closed) settle()
                }
            }
        }

    override fun listen(listener: () -> Unit): Cancellable {
        listeners += listener
        return Cancellable { listeners -= listener }
    }

    /**
     * The step follows the overlay's choice ([overlayOn]: `OverlayEngine.enabled`) and the
     * resolution of the stored settings ([settings]: `Settings.values`), INFO-5 and OVL-9. Called
     * once both exist; a second call with the same states changes nothing.
     */
    fun follow(overlayOn: State<Boolean>, settings: State<StoredSettings>) {
        if (closed) return
        val current = stepSource.value
        if (current != null && current.overlayOn === overlayOn && current.settings === settings) return
        stepSource.value = StepSource(overlayOn, settings)
        settle()
    }

    /** Selects an instant (the tape, its accessibility actions, a return): to its step with `Sun & shade` (INFO-5). */
    fun select(instantMs: Long) {
        if (closed) return
        // Before the activity is in front, only a return after the platform ended the app selects (VIEW-4).
        if (!inFront) restored = true
        chosen.longValue = instantMs
        settle()
    }

    /**
     * `OK` in the date picker (INFO-4): that date with the selected wall-clock time, a skipped one
     * moved forward by the gap and a repeated one at its first occurrence (CLOCK-2). The date
     * already selected keeps the instant, as `OK` on an unchanged time does.
     */
    fun selectDate(date: LocalDate) {
        if (closed) return
        val zone = zoneNow.value
        if (date == day.value.date) return
        val local = Instant.ofEpochMilli(instant.value).atZone(zone)
        chosen.longValue = resolveWallClock(date, local.hour, local.minute, zone)
        settle()
    }

    /**
     * `OK` in the clock picker (INFO-4): that wall-clock time on the selected date (CLOCK-2); an
     * unchanged time keeps the instant, also a second occurrence of a repeated time.
     */
    fun selectTime(hour: Int, minute: Int) {
        if (closed) return
        val zone = zoneNow.value
        val local = Instant.ofEpochMilli(instant.value).atZone(zone)
        if (local.hour == hour && local.minute == minute) return
        chosen.longValue = resolveWallClock(day.value.date, hour, minute, zone)
        settle()
    }

    /** `Now`: the current time truncated to the minute (INFO-4), at its step with `Sun & shade` (INFO-5). */
    fun now() {
        if (closed) return
        chosen.longValue = truncated(platform.clock.nowMs())
        settle()
    }

    /**
     * The panel is shown in [activity]. Its first showing in an activity is a launch, which selects
     * the current time (INFO-4, VIEW-5), unless the platform restored that activity's state, which
     * selected the saved time before the activity came to the front (VIEW-4).
     */
    fun shownIn(activity: Any) {
        if (closed || host?.get() === activity) return
        host = WeakReference(activity)
        if (restored) {
            restored = false
        } else {
            now()
        }
    }

    /** The app returns to the front (or starts): it takes the device's zone (CLOCK-1); the instant stays. */
    override fun onForeground() {
        if (closed) return
        inFront = true
        platform.clock.refreshZone()
        val zone = platform.clock.zone()
        if (zone != zoneNow.value) zoneNow.value = zone
        followYear()
        settle()
    }

    override fun onBackground() {
        inFront = false
        yearTimer?.cancel()
        yearTimer = null
    }

    override fun close() {
        if (closed) return
        closed = true
        yearTimer?.cancel()
        yearTimer = null
        observer.dispose()
        listeners.clear()
    }

    /** Reads the current year in the app's zone, and wakes at the next New Year there to read it again (INFO-4). */
    private fun followYear() {
        yearTimer?.cancel()
        val now = platform.clock.nowMs()
        val zone = zoneNow.value
        val year = yearAt(now, zone)
        if (yearNow.intValue != year) yearNow.intValue = year
        yearTimer = platform.clock.schedule(nextYearStartMs(now, zone) - now, "selection: the year ends") {
            yearTimer = null
            if (!closed && inFront) followYear()
        }
    }

    /** The step of the overlay with `Sun & shade`, or null with `Off` (INFO-5). */
    private fun overlayStep(): Int? = stepSource.value?.step()

    /** Whether the selected time left its step, or a change has not been told yet. */
    private fun unsettled(): Boolean {
        val shown = instant.value
        return chosen.longValue != shown || shown != notifiedInstant || day.value != notifiedDay
    }

    /** Keeps the step that the selected time went to, and tells the listeners of a change. */
    private fun settle() {
        val shown = instant.value
        if (chosen.longValue != shown) chosen.longValue = shown
        val d = day.value
        if (shown == notifiedInstant && d == notifiedDay) return
        notifiedInstant = shown
        notifiedDay = d
        for (l in listeners.toList()) l()
    }

    private fun stepsOf(day: Day, stepMinutes: Int): LongArray {
        val cached = stepsCache
        if (cached != null && cached.day == day && cached.stepMinutes == stepMinutes) return cached.starts
        val made = StepsOf(day, stepMinutes, steps(day, stepMinutes))
        stepsCache = made
        return made.starts
    }

    /**
     * A state computed from other states at each read. Compose observes the states it reads, as it
     * would a derived state's; unlike one, it keeps no record of its own, which the snapshot system
     * would start from a record that every graph shares (D3).
     */
    private class Computed<T>(private val compute: () -> T) : State<T> {
        override val value: T get() = compute()
    }

    private class StepsOf(val day: Day, val stepMinutes: Int, val starts: LongArray)

    /** What the step follows: the overlay's choice and the resolution. */
    private class StepSource(val overlayOn: State<Boolean>, val settings: State<StoredSettings>) {
        fun step(): Int? = if (overlayOn.value) settings.value.resolution.stepMinutes else null
    }

    private companion object {
        /** The tape's step with the overlay `Off` (INFO-5). */
        const val OFF_STEP_MINUTES = 5

        fun truncated(ms: Long): Long = Math.floorDiv(ms, MINUTE_MS) * MINUTE_MS
    }
}
