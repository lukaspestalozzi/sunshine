package sunshine.harness.steps

import java.io.File
import java.util.WeakHashMap
import sunshine.app.platform.PlatformDecoder
import sunshine.app.ui.MainActivity
import sunshine.harness.cases.Calc
import sunshine.harness.cases.CaseCatalog
import sunshine.harness.cases.CaseOutcome
import sunshine.harness.cases.CaseRunner
import sunshine.harness.cases.TerrariumDecodeResult
import sunshine.harness.geo.Position
import sunshine.harness.run.Registry
import sunshine.harness.run.StepContext
import sunshine.harness.world.Horizons
import sunshine.harness.world.PinnedTerrain
import sunshine.harness.world.SyntheticTerrain
import sunshine.harness.world.Terrarium
import sunshine.harness.world.World

/**
 * The steps of terrain, horizon and sun (STEPS.md 6.3: 20 to 24, 202) and of cases (6.17: 199 to
 * 201), package 06. Each is a world step: it changes the simulated world at the moment it runs
 * (STEPS.md 4) and takes no S.
 *
 * - Terrain (20 to 22) reaches the app only as elevation tiles (4.3, QA-6): the step replaces the
 *   world's terrain, from which the elevation server draws and encodes each tile the app asks for
 *   (`world/Terrain.kt`, `world/WebpWriter.kt`) or sends the pinned files (`world/Pinned.kt`).
 * - A stated horizon (23, 24) or sun (202) reaches the app through `AppGraph.overrides`, which
 *   the app asks before it computes the crosshair's horizon or the sun's position there (4.6
 *   items 5 and 7); nothing else of the app is replaced. The world keeps what is stated for the
 *   whole scenario (`world/Horizons.kt`), and it is written into the app's graph now when the app
 *   runs, and into each graph that a later launch builds: before the app's activity is created,
 *   through the application's activity lifecycle callbacks, so before the app can compute
 *   anything. The same on the JVM and on the emulator: no step of this file uses the device.
 * - A case (199 to 201) runs through the case runner of package 03 (`cases/CaseRunner.kt`), with
 *   the app's own calculations (QA-4), and fails with the runner's sentence: each failed value
 *   with its expected and actual value and tolerance.
 */
fun terrainSteps(r: Registry) = TerrainSteps.register(r)

private object TerrainSteps {
    fun register(r: Registry) {
        // 20 `the terrain is a plain at {height}`: every position has that height; replaces the terrain given before.
        r.step(20) {
            val height = param<Double>(0)
            world.terrain = attempt { SyntheticTerrain.plain(height) }
        }

        // 21 `the terrain around {position} is:`: synthetic terrain anchored at the position (4.3); replaces the terrain given before.
        r.step(21) {
            val anchor = param<Position>(0)
            val w = world
            world.terrain = attempt { SyntheticTerrain.around(anchor, table) { w.fault(it) } }
        }

        // 22 `the terrain is the pinned tile set/sets {sets}`: real terrain (4.3); other tiles fail the scenario.
        r.step(22) {
            val sets = param<List<String>>(0)
            val w = world
            world.terrain = attempt { PinnedTerrain(w.pinned, sets) { w.fault(it) } }
        }

        // 23 `the horizon at {position} is complete at {angle} in every direction`.
        r.step(23) {
            val position = param<Position>(0)
            val angle = param<Double>(1)
            world.horizons.state(position, attempt { Horizons.complete(angle) })
            reachApp(this)
        }

        // 24 `the horizon at {position} is:`: a profile by rows, later rows overriding earlier ones.
        r.step(24) {
            val position = param<Position>(0)
            world.horizons.state(position, attempt { Horizons.fromTable(table) })
            reachApp(this)
        }

        // 202 `the sun at the crosshair is at the azimuth {angle} and the geometric elevation {angle}`.
        r.step(202) {
            val azimuth = param<Double>(0)
            val elevation = param<Double>(1)
            attempt { world.horizons.stateSun(azimuth, elevation) }
            reachApp(this)
        }

        // 199 `the case {text}`: the case of that name in spec/cases/ or spec/extra-cases/.
        r.step(199) {
            val name = param<String>(0)
            val root = root(this)
            if (CaseCatalog(root).folder(name) == null) fail("there is no case `$name` in spec/cases/ or spec/extra-cases/")
            synchronized(cases) { cases[world] = CaseState(name) }
        }

        // 200 `the case runs`: the case runner computes it as QA-4 and spec/cases/README.md say.
        r.step(200) {
            val state = synchronized(cases) { cases[world] } ?: fail("no case is named: step 199 names it before it runs")
            state.outcome = CaseRunner(root(this), calc(this), { PlatformDecoder() }).run(state.name)
        }

        // 201 `the result of the case is as expected`: every field of its [expected] passes.
        r.step(201) {
            val state = synchronized(cases) { cases[world] } ?: fail("no case is named: step 199 names it")
            val outcome = state.outcome ?: fail("the case `${state.name}` has not run: step 200 runs it")
            if (!outcome.passed) fail(outcome.sentence())
        }
    }

    /** What a step does with its input, whose own message names what is wrong with it. */
    private inline fun <T> StepContext.attempt(block: () -> T): T = try {
        block()
    } catch (e: IllegalArgumentException) {
        fail(e.message ?: e.toString())
    } catch (e: IllegalStateException) {
        fail(e.message ?: e.toString())
    }

    // --- Stated horizons and sun (4.6 items 5 and 7) ------------------------------------------------

    /**
     * Makes what the world states reach the app: into the graph of the running app now, and into
     * the graph of every later launch before its activity is created (`Horizons.reach`), while the
     * app's platform is this world's (its S).
     */
    private fun reachApp(c: StepContext) {
        val process = c.device.process
        val app = process.app
        val world = c.world
        world.horizons.reach(app) { app.platform.clock === world.clock.s }
        if (process.running && process.activity is MainActivity) c.run.appCode { world.horizons.applyTo(app.graph.overrides) }
    }

    // --- Cases (6.17) ---------------------------------------------------------------------------------

    /** The case that a scenario named (199) and its outcome once it ran (200). */
    private class CaseState(val name: String) {
        @Volatile var outcome: CaseOutcome? = null
    }

    private val cases = WeakHashMap<World, CaseState>()

    private fun root(c: StepContext): File = c.world.pinned.repository
        ?: c.fail("the cases need the repository's root (the system property sunshine.root)")

    /**
     * The calculations a case runs with: the app's own (`Calc()`, QA-4). Only the self-test's
     * scenarios (capability `selftest-…`) may name a stand-in by a tag, as the stub stands in for
     * the app, so that the steps can be shown passing and failing whatever calculations the app
     * has yet: `@calc-harness-terrarium` decodes the colours of a `terrarium-decode` case with the
     * harness's own Terrarium (TERR-1), `@calc-harness-terrarium-off` the same 0.5 m too high.
     */
    private fun calc(c: StepContext): Calc {
        val scenario = c.world.scenario
        val tag = scenario.tagValue("calc-") ?: return Calc()
        if (!scenario.capability.startsWith("selftest-")) c.fail("the tag @calc-$tag belongs to the self-test's scenarios only")
        val offset = when (tag) {
            "harness-terrarium" -> 0.0
            "harness-terrarium-off" -> 0.5
            else -> c.fail("no stand-in calculation @calc-$tag")
        }
        return Calc(terrariumDecode = { input, _ -> TerrariumDecodeResult(input.rgb.map { Terrarium.height(it) + offset }) })
    }
}
