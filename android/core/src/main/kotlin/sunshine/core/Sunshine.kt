package sunshine.core

// Sunshine of a point (LIGHT-1, LIGHT-2, INFO-6; design D4.3). Signatures by package 04; package
// 19 writes the bodies.

/** The sun's position at an instant and position: the computed sun, or a synthetic one (QA-4, STEPS 4.6 item 7). */
fun interface SunModel {
    fun at(instantMs: Long, p: LatLon): SunPosition
}

/** The state of a point with this horizon when the sun stands there (LIGHT-1); no horizon: unknown. */
fun pointState(sun: SunPosition, horizon: Horizon?): SunState = TODO("package 19")

/** The sun periods of a day, each from its start to its end in ms; null: unknown (LIGHT-2). */
data class Periods(val list: List<LongRange>?)

/** The sun periods of a day at a position (LIGHT-2). */
fun sunPeriods(day: Day, p: LatLon, horizon: Horizon?, sun: SunModel): Periods = TODO("package 19")

/** The state of each step of a day (INFO-6), in the order of `steps(day, stepMinutes)`. */
fun stepStates(day: Day, stepMinutes: Int, p: LatLon, horizon: Horizon?, sun: SunModel): Array<StepState> = TODO("package 19")

/** Whether it is night: the sun's upper edge at or below 0° (SKY-4). */
fun isNight(sun: SunPosition): Boolean = TODO("package 19")
