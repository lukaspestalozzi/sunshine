package sunshine.harness.stub

import sunshine.app.engine.Work
import sunshine.app.engine.WorkRun
import sunshine.app.platform.Cancellable
import sunshine.app.platform.HttpEvents
import sunshine.app.platform.HttpRequest
import sunshine.app.platform.Platform
import sunshine.app.testhook.KeptTileKind
import sunshine.core.TileKey
import sunshine.harness.run.JsonObject
import sunshine.harness.ui.Timing
import sunshine.harness.world.Servers

/**
 * The self-test's stand-in for the app's works (steps 195 to 198; package 13): the stub has no
 * `Works` of its own, so the map's stage lends these to the timing steps through
 * [Timing.standIn], for its run's platform. A stage's `"works"` object holds, by the work's name
 * in lower case (`sun`, `altitude`, `horizon`, `periods`, `overlay`, `fresh_day`, `day_after_pan`,
 * `fresh_day_after_pan`): `ms`, the real time that each run spends on the compute pool, measured
 * by the platform's stopwatch; `tiles`, elevation tiles (`z/x/y`) that the first run requests
 * from the elevation server and waits for, and that later runs find held; `kept`, tiles that the
 * first run reports as read from storage. A work without an entry fails as the app's does.
 */
class StubWorks(private val config: JsonObject) {
    private val held = HashSet<TileKey>()

    /** Lends the works to the timing steps of the run whose platform is [platform]. */
    fun install(platform: Platform) {
        Timing.standIn(platform) { work, _, done -> start(platform, work, done) }
    }

    private fun start(p: Platform, work: Work, done: (Result<WorkRun>) -> Unit): Cancellable {
        val name = work.name.lowercase()
        if (!config.has(name)) {
            p.tasks.post("stub works") { done(Result.failure(UnsupportedOperationException("the stub has no work $name"))) }
            return Cancellable {}
        }
        val w = config.obj(name)
        val tiles = keys(w, "tiles")
        val kept = keys(w, "kept")
        val missing = tiles.filter { it !in held }
        val read = (tiles + kept).toSet()
        val compute = {
            p.tasks.compute("stub work $name", { _ ->
                val watch = p.clock.stopwatch()
                val spin = w.long("ms") * 1_000_000L
                while (watch.elapsedNanos() < spin) Thread.onSpinWait()
                watch.elapsedNanos()
            }, { r -> done(r.map { WorkRun(it, read) }) })
        }
        if (missing.isEmpty()) {
            compute()
            return Cancellable {}
        }
        for (k in kept) p.hook?.keptTileRead(KeptTileKind.ELEVATION, k, p.clock.nowMs())
        var left = missing.size
        for (k in missing) {
            p.http.start(
                HttpRequest("https://${Servers.ELEVATION}/${k.z}/${k.x}/${k.y}.webp"),
                object : HttpEvents {
                    override fun connected() {}

                    override fun firstByte() {}

                    override fun done(status: Int, headers: Map<String, String>, body: ByteArray) = arrived(k)

                    override fun failed(reason: String) = arrived(k)

                    private fun arrived(key: TileKey) {
                        held.add(key)
                        left--
                        if (left == 0) compute()
                    }
                }
            )
        }
        return Cancellable {}
    }

    private fun keys(w: JsonObject, name: String): List<TileKey> = w.listOrNull(name).orEmpty().map { v ->
        val (z, x, y) = (v as String).split('/').map { it.toInt() }
        TileKey(z, x, y)
    }
}
