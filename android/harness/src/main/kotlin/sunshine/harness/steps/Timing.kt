package sunshine.harness.steps

import java.math.BigDecimal
import sunshine.harness.geo.Position
import sunshine.harness.run.Bound
import sunshine.harness.run.Count
import sunshine.harness.run.DateTime
import sunshine.harness.run.Registry
import sunshine.harness.run.ScenarioRun
import sunshine.harness.ui.Gestures
import sunshine.harness.ui.Timing

/**
 * Timing and data volume (STEPS.md 6.16; package 13): steps 194 to 198. The works run through the
 * app's own code and its own stopwatch (`ui/Timing.kt`); on the JVM the numbers are the local
 * loop's only, and the emulator's timing run is the one whose budgets count (BUDGET-2, design D6.3).
 */
fun timingSteps(r: Registry) = TimingSteps.register(r)

private object TimingSteps {
    private val timings = java.util.WeakHashMap<ScenarioRun, Timing>()

    private fun timing(run: ScenarioRun): Timing = synchronized(timings) { timings.getOrPut(run) { Timing(run) } }

    fun register(r: Registry) {
        // 194 `the timed view is {n} × {n} pt at map zoom {zoom} centred on {position}, at {datetime}( with {text})`.
        r.step(194) {
            timing(run).setView(
                param<Double>(0),
                param<Double>(1),
                param<Double>(2),
                param<Position>(3),
                param<DateTime>(4),
                if (has(5)) param<String>(5) else null
            )
        }

        // 195 `{work} is measured as {label}`: 2 runs uncounted (the first cold), then the median of 5.
        r.step(195) {
            timing(run).measure(param<String>(0), param<String>(1))
        }

        // 196 `the measurement {label} is {bound} {n} ms`.
        r.step(196) {
            val label = param<String>(0)
            val bound = param<Bound>(1)
            val limit = param<Double>(2)
            val m = timing(run).measurement(label)
            val limitNanos = BigDecimal.valueOf(limit).movePointRight(6)
            val actual = BigDecimal.valueOf(m.medianNanos)
            val holds = when (bound) {
                Bound.AT_MOST -> actual <= limitNanos
                Bound.LESS_THAN -> actual < limitNanos
            }
            expect(holds) {
                "the measurement `$label` is ${Timing.ms(m.medianNanos)} ms (the median of ${m.runsNanos.joinToString(", ") {
                    Timing.ms(it)
                }} ms), " +
                    "expected ${bound.words} ${Gestures.fmt(limit)} ms"
            }
        }

        // 197 `the measurement {label} is at most {n} times the measurement {label}`: a ratio of the same run (BUDGET-4).
        r.step(197) {
            val a = timing(run).measurement(param<String>(0))
            val factor = param<Double>(1)
            val b = timing(run).measurement(param<String>(2))
            val holds = BigDecimal.valueOf(a.medianNanos) <= BigDecimal.valueOf(factor).multiply(BigDecimal.valueOf(b.medianNanos))
            expect(holds) {
                val ratio = if (b.medianNanos == 0L) "∞" else Gestures.fmt(a.medianNanos.toDouble() / b.medianNanos)
                // The counted runs too, so that a report tells a steady ratio from runs that warm up (round 6).
                val runs = { m: Timing.Measurement -> "the median of ${m.runsNanos.joinToString(", ") { Timing.ms(it) }} ms" }
                "the measurement `${param<String>(0)}` is ${Timing.ms(a.medianNanos)} ms (${runs(a)}), $ratio times the measurement " +
                    "`${param<String>(2)}` of ${Timing.ms(b.medianNanos)} ms (${runs(b)}), expected at most ${Gestures.fmt(factor)} times"
            }
        }

        // 198 `the work measured as {label} read {count} different elevation tiles( of zoom {zooms})`: in its cold run (BUDGET-5).
        r.step(198) {
            val label = param<String>(0)
            val count = param<Count>(1)
            val zooms = if (has(2)) param<Set<Int>>(2) else null
            val tiles = timing(run).measurement(label).coldTiles.filter {
                zooms == null || it.z in zooms
            }.sortedWith(compareBy({ it.z }, { it.x }, { it.y }))
            val of = zooms?.let { " of zoom ${it.sorted().joinToString(" or ")}" } ?: ""
            expect(count.holds(tiles.size)) {
                "the work measured as `$label` read ${tiles.size} different elevation tiles$of in its cold run, expected $count" +
                    if (tiles.isEmpty()) {
                        ""
                    } else {
                        ": " + tiles.take(8).joinToString(", ") { "${it.z}/${it.x}/${it.y}" } +
                            if (tiles.size > 8) ", …" else ""
                    }
            }
        }
    }
}
