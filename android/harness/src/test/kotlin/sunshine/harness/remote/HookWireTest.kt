package sunshine.harness.remote

import android.os.Bundle
import android.os.Parcel
import org.junit.Assert.assertEquals
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import sunshine.app.testhook.Computation
import sunshine.app.testhook.ComputationKind
import sunshine.app.testhook.DrawnTile
import sunshine.app.testhook.KeptTileKind
import sunshine.app.testhook.PositionRequest
import sunshine.app.testhook.TestHook
import sunshine.core.Camera
import sunshine.core.LatLon
import sunshine.core.TileKey

/** The hook's reports and the headers through a `Parcel` (design-stages-2-3.md R8, step 3a.4). */
@RunWith(RobolectricTestRunner::class)
class HookWireTest {
    /** Records each report as the text of its call. */
    private class Recorder : TestHook {
        val calls = ArrayList<String>()

        override fun frame(atMs: Long, camera: Camera, tiles: List<DrawnTile>) {
            calls.add("frame $atMs $camera $tiles")
        }

        override fun computationStarted(computation: Computation, atMs: Long) {
            calls.add("started $computation $atMs")
        }

        override fun computationEnded(computation: Computation, atMs: Long, finished: Boolean) {
            calls.add("ended $computation $atMs $finished")
        }

        override fun positionsRequested(request: PositionRequest, atMs: Long) {
            calls.add("requested $request $atMs")
        }

        override fun positionsStopped(atMs: Long) {
            calls.add("stopped $atMs")
        }

        override fun positionTaken(latDeg: Double, lonDeg: Double, accuracyM: Double?, atMs: Long) {
            calls.add("taken $latDeg $lonDeg $accuracyM $atMs")
        }

        override fun keptTileRead(kind: KeptTileKind, key: TileKey, atMs: Long) {
            calls.add("kept $kind $key $atMs")
        }

        override fun measured(label: String, nanos: Long) {
            calls.add("measured $label $nanos")
        }
    }

    /** Sends every report of [reports] through a world whose hook records them, each call through a `Parcel`. */
    private fun through(reports: TestHook.() -> Unit): List<String> {
        val recorder = Recorder()
        val world = Rpc.loopback { method, args ->
            assertEquals(SeamMethods.REPORT, method)
            HookWire.deliver(args, recorder)
            Bundle()
        }
        AgentSeam(world) { it() }.hook.reports()
        return recorder.calls
    }

    @Test
    fun everyReportArrivesWithItsValues() {
        val camera = Camera(LatLon(46.5, 7.9), 12.25)
        val tiles =
            listOf(
                DrawnTile(TileKey(12, 2140, 1447), 0.0, -3.5, 256.0, 252.5),
                DrawnTile(TileKey(12, 2141, 1447), 256.0, -3.5, 512.0, 252.5)
            )
        val sun = Computation(ComputationKind.SUN_AND_SHADE, "2025-12-21", 600_000L, unknownCells = true)
        val horizon = Computation(ComputationKind.HORIZON)
        val request = PositionRequest(listOf("gps", "network"), highestAccuracy = true, minIntervalMs = 1000L)
        val sent: TestHook.() -> Unit = {
            frame(1L, camera, tiles)
            computationStarted(sun, 2L)
            computationEnded(horizon, 3L, finished = false)
            positionsRequested(request, 4L)
            positionsStopped(5L)
            positionTaken(46.1, 7.2, null, 6L)
            positionTaken(46.1, 7.2, 12.5, 7L)
            keptTileRead(KeptTileKind.ELEVATION, TileKey(10, 535, 361), 8L)
            measured("tiles", 9_000_000L)
        }
        val direct = Recorder().apply(sent).calls
        assertEquals(direct, through(sent))
    }

    @Test
    fun headersKeepTheirOrder() {
        val headers = linkedMapOf("content-type" to "image/png", "age" to "0", "cache-control" to "max-age=60")
        val bundle = Bundle().apply { HookWire.writeMap(this, headers) }
        val parcel = Parcel.obtain()
        try {
            parcel.writeBundle(bundle)
            parcel.setDataPosition(0)
            val read = HookWire.readMap(parcel.readBundle(javaClass.classLoader)!!)
            assertEquals(headers.toList(), read.toList())
        } finally {
            parcel.recycle()
        }
    }
}
