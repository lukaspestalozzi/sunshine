package sunshine.harness.world

import android.app.Activity
import android.app.Application
import android.os.Bundle
import kotlin.math.abs
import kotlin.math.roundToLong
import sunshine.app.SunshineApplication
import sunshine.app.engine.Overrides
import sunshine.app.ui.MainActivity
import sunshine.core.Horizon
import sunshine.core.LatLon
import sunshine.core.SunPosition
import sunshine.harness.geo.Position

/**
 * Horizon profiles that a scenario states in place of the computed ones (STEPS.md 4.3 and 4.6
 * item 5, steps 23 and 24), and the sun of step 202 (4.6 item 7). By default (4.1) the app
 * computes the horizon from the terrain and the sun's position, and nothing is stated.
 *
 * The world keeps what is stated for the whole scenario, so that it holds across launches and
 * process ends; [applyTo] writes it into the app's `AppGraph.overrides` (package 04's
 * `Overrides`), which the app asks before it computes a horizon at the crosshair or the sun's
 * position there. Nothing else of the app is replaced: the app takes a stated horizon between grid
 * azimuths as TERR-4 and TERR-5 say, near its location as 4.3 says (within 0.00015°, the nearer
 * where two are that near), and derives from a stated sun what step 202 lists. Thread-safe.
 */
class Horizons {
    /**
     * A horizon on TERR-4's grid of [AZIMUTHS] azimuths (every 0.25° from north, clockwise): the
     * lower and the upper bound of the horizon angle in degrees at each, equal where the azimuth is
     * complete (TERR-5: complete where the upper bound is at or below the lower).
     */
    class Profile(val lowerDeg: DoubleArray, val upperDeg: DoubleArray) {
        init {
            require(lowerDeg.size == AZIMUTHS && upperDeg.size == AZIMUTHS) { "a horizon holds $AZIMUTHS azimuths" }
            for (i in 0 until AZIMUTHS) {
                require(lowerDeg[i] in -90.0..90.0 && upperDeg[i] in -90.0..90.0) {
                    "a horizon angle lies between −90° and 90°, found ${lowerDeg[i]}° and ${upperDeg[i]}° at ${i * GRID_DEG}°"
                }
                // TERR-5: where the upper bound is at or below the lower, the azimuth is complete.
                if (upperDeg[i] < lowerDeg[i]) upperDeg[i] = lowerDeg[i]
            }
        }

        /** Whether the grid azimuth [index] is complete. */
        fun completeAt(index: Int): Boolean = upperDeg[index] <= lowerDeg[index]

        /** As the app's type (`sunshine.core.Horizon`, design D4.2), for `Overrides`. */
        fun toHorizon(): Horizon = Horizon(
            FloatArray(AZIMUTHS) { lowerDeg[it].toFloat() },
            FloatArray(AZIMUTHS) { if (completeAt(it)) lowerDeg[it].toFloat() else upperDeg[it].toFloat() }
        )
    }

    /** The sun of step 202: an azimuth (0° north, clockwise) and a geometric elevation (SKY-1), in degrees. */
    data class Sun(val azimuthDeg: Double, val elevationDeg: Double)

    private val profiles = LinkedHashMap<Pair<Double, Double>, Pair<Position, Profile>>()

    /** The sun stated by step 202, or null: computed (SKY-1). */
    @Volatile var sun: Sun? = null
        private set

    /** States the horizon at [position]; a later one at the same position replaces it (step 24: later rows override earlier ones). */
    @Synchronized
    fun state(position: Position, profile: Profile) {
        profiles[position.lat to position.lon] = position to profile
    }

    /** States the sun at the crosshair (step 202): from now on, wherever the crosshair is and whatever the selected time. */
    fun stateSun(azimuthDeg: Double, elevationDeg: Double) {
        require(elevationDeg in -90.0..90.0) { "a geometric elevation lies between −90° and 90°, found $elevationDeg°" }
        sun = Sun(azimuthDeg.mod(360.0), elevationDeg)
    }

    /** The stated horizons, in the order stated. */
    @Synchronized
    fun stated(): List<Pair<Position, Profile>> = profiles.values.toList()

    /** The profiles given so far, by position: the lower bound at each grid azimuth from north; none by default. */
    @Synchronized
    fun given(): Map<Position, List<Double>> = profiles.values.associate { (p, profile) -> p to profile.lowerDeg.toList() }

    /** Gives the complete horizon at [position] as the angles in degrees at the [AZIMUTHS] grid azimuths from north. */
    fun give(position: Position, degrees: List<Double>) {
        require(degrees.size == AZIMUTHS) { "a horizon holds $AZIMUTHS azimuths, found ${degrees.size}" }
        state(position, Profile(degrees.toDoubleArray(), degrees.toDoubleArray()))
    }

    /** Whether anything is stated. */
    @Synchronized
    fun isEmpty(): Boolean = profiles.isEmpty() && sun == null

    /** Writes every stated horizon and the stated sun into the app's [overrides] (STEPS.md 4.6 items 5 and 7). */
    fun applyTo(overrides: Overrides) {
        for ((position, profile) in stated()) overrides.stateHorizon(LatLon(position.lat, position.lon), profile.toHorizon())
        sun?.let { overrides.sun = SunPosition(it.azimuthDeg, it.elevationDeg) }
    }

    private var hook: Hook? = null

    /**
     * From now on, before each of the app's activities (`MainActivity`, not the self-test's stub)
     * is created in [app], writes what is stated into the graph of the process (which this builds,
     * as the activity would a moment later): so every graph that a launch builds, also after a
     * process end, has it before the app can compute anything. Once per world; while [current]
     * is false (a hook left from another scenario in the same process) the hook removes itself.
     */
    @Synchronized
    fun reach(app: Application, current: () -> Boolean) {
        if (hook != null) return
        hook = Hook(app, current).also { app.registerActivityLifecycleCallbacks(it) }
    }

    private inner class Hook(private val app: Application, private val current: () -> Boolean) : Application.ActivityLifecycleCallbacks {
        override fun onActivityPreCreated(activity: Activity, savedInstanceState: Bundle?) {
            if (activity !is MainActivity) return
            if (!current()) {
                app.unregisterActivityLifecycleCallbacks(this)
                return
            }
            applyTo((activity.application as SunshineApplication).graph.overrides)
        }

        override fun onActivityCreated(activity: Activity, savedInstanceState: Bundle?) {}

        override fun onActivityStarted(activity: Activity) {}

        override fun onActivityResumed(activity: Activity) {}

        override fun onActivityPaused(activity: Activity) {}

        override fun onActivityStopped(activity: Activity) {}

        override fun onActivitySaveInstanceState(activity: Activity, outState: Bundle) {}

        override fun onActivityDestroyed(activity: Activity) {}
    }

    companion object {
        /** TERR-4's grid: 1440 azimuths, every 0.25°. */
        const val AZIMUTHS = 1440
        const val GRID_DEG = 0.25

        /** Step 23: complete at [angleDeg] at every grid azimuth. */
        fun complete(angleDeg: Double): Profile {
            require(angleDeg in -90.0..90.0) { "a horizon angle lies between −90° and 90°, found $angleDeg°" }
            return Profile(DoubleArray(AZIMUTHS) { angleDeg }, DoubleArray(AZIMUTHS) { angleDeg })
        }

        /**
         * Step 24: a profile by rows (header row first), later rows overriding earlier ones, that
         * together cover every grid azimuth. Columns `azimuths` (`0°–359.75°`, `80°–100°` or one
         * grid azimuth, clockwise, both included), `angle` (the horizon angle; the lower bound
         * where `upper` is given) and `upper` (empty for a complete azimuth, else the upper bound).
         * Throws [IllegalArgumentException] naming the row and what is wrong.
         */
        fun fromTable(table: List<List<String>>): Profile {
            require(table.isNotEmpty()) { "the table has no header row" }
            val header = table[0].map { it.trim() }
            val columns = listOf("azimuths", "angle", "upper")
            require(header.toSet() == columns.toSet() && header.size == columns.size) {
                "the table's columns are ${header.joinToString(", ")}, expected ${columns.joinToString(", ")}"
            }
            val lower = DoubleArray(AZIMUTHS) { Double.NaN }
            val upper = DoubleArray(AZIMUTHS) { Double.NaN }
            for ((index, row) in table.drop(1).withIndex()) {
                require(row.size == header.size) { "row ${index + 1} has ${row.size} cells, the header ${header.size}" }
                val cell = header.zip(row.map { it.trim() }).toMap()
                val where = "row ${index + 1}"
                val (from, to) = gridRange(cell.getValue("azimuths"), where)
                val angle = angle(cell.getValue("angle"), "$where: `angle`")
                val up = cell.getValue("upper").takeIf { it.isNotEmpty() }?.let { angle(it, "$where: `upper`") } ?: angle
                var i = from
                while (true) {
                    lower[i] = angle
                    upper[i] = up
                    if (i == to) break
                    i = (i + 1) % AZIMUTHS
                }
            }
            val missing = (0 until AZIMUTHS).filter { lower[it].isNaN() }
            require(missing.isEmpty()) {
                "the rows leave ${missing.size} grid azimuth(s) without an angle, the first ${format(missing.first() * GRID_DEG)}°"
            }
            return Profile(lower, upper)
        }

        /** A range of grid azimuths, as indices from [first] clockwise to [last], both included. */
        private fun gridRange(text: String, where: String): Pair<Int, Int> {
            val parts = text.split('–')
            require(parts.size in 1..2 && parts.all { it.endsWith("°") }) {
                "$where: `$text` is no grid azimuth or range of them such as `80°–100°`"
            }
            val values = parts.map { gridValue(it.removeSuffix("°"), "$where: `$text`") }
            val first = index(values.first())
            // A range as wide as the grid, such as `0°–359.75°` or `0°–360°`, holds every grid azimuth.
            if (values.last() - values.first() >= 360.0 - GRID_DEG) return first to (first + AZIMUTHS - 1) % AZIMUTHS
            return first to index(values.last())
        }

        /** An azimuth on the grid, in degrees from 0° to 360°. */
        private fun gridValue(text: String, where: String): Double {
            val v = text.replace('−', '-').toDoubleOrNull() ?: throw IllegalArgumentException("$where is no azimuth")
            require(v in 0.0..360.0) { "$where: the azimuth $v° is not within 0° to 360°" }
            val steps = v / GRID_DEG
            require(abs(steps - steps.roundToLong()) < 1e-9) { "$where: $v° is no grid azimuth (every 0.25°, TERR-4)" }
            return v
        }

        private fun index(v: Double): Int = ((v / GRID_DEG).roundToLong() % AZIMUTHS).toInt()

        /** An angle `10°`, `-1°`, `−0.5°`. */
        private fun angle(text: String, where: String): Double {
            val m =
                Regex("([-−]?\\d+(?:\\.\\d+)?)°").matchEntire(text)
                    ?: throw IllegalArgumentException("$where: `$text` is no angle such as `10°`")
            val v = m.groupValues[1].replace('−', '-').toDouble()
            require(v in -90.0..90.0) { "$where: a horizon angle lies between −90° and 90°, found $v°" }
            return v
        }

        private fun format(v: Double): String = if (v == Math.floor(v)) v.toLong().toString() else v.toString()
    }
}
