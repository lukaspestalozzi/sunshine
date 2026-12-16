package sunshine.app.state

import androidx.compose.runtime.State
import androidx.compose.runtime.mutableStateOf
import java.time.Instant
import java.time.LocalDate
import sunshine.app.data.AppService
import sunshine.app.engine.SelectionInput
import sunshine.app.platform.Cancellable
import sunshine.app.platform.Platform
import sunshine.core.Day

/**
 * The selected time and day (CLOCK-1 to CLOCK-4, INFO-4): at launch and after `Now` the current
 * time truncated to the minute; the day in the app's zone; what a return to the foreground changes.
 * Package 23 writes the body; until then the selection is the launch's minute.
 */
class Selection(private val platform: Platform, private val camera: CameraState) :
    SelectionInput,
    AppService {
    private val currentInstant = mutableStateOf(platform.clock.nowMs() / MINUTE_MS * MINUTE_MS)
    private val currentDay = mutableStateOf(dayAt(currentInstant.value))

    override val instant: State<Long> = currentInstant
    override val day: State<Day> = currentDay

    override fun listen(listener: () -> Unit): Cancellable = Cancellable {}

    /** Selects an instant (the tape, the clock dialog, INFO-4, INFO-5). */
    fun select(instantMs: Long) {}

    /** Selects a date, keeping the wall-clock time (INFO-4). */
    fun selectDate(date: LocalDate) {}

    /** `Now`: the current time truncated to the minute (INFO-4). */
    fun now() {}

    /** The day of an instant in the app's zone, until package 23 takes `sunshine.core.dayOf`. */
    private fun dayAt(instantMs: Long): Day {
        val zone = platform.clock.zone()
        val date = Instant.ofEpochMilli(instantMs).atZone(zone).toLocalDate()
        val start = date.atStartOfDay(zone).toInstant().toEpochMilli()
        val end = date.plusDays(1).atStartOfDay(zone).toInstant().toEpochMilli()
        return Day(date, zone, start, end)
    }

    private companion object {
        const val MINUTE_MS = 60_000L
    }
}
