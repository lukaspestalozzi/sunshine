package sunshine.app.engine

import android.content.Context
import android.os.Handler
import android.os.Looper
import androidx.test.core.app.ApplicationProvider
import kotlin.math.PI
import kotlin.math.atan
import kotlin.math.sinh
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import sunshine.app.data.Connectivity
import sunshine.app.data.ElevationStore
import sunshine.app.data.FakeClock
import sunshine.app.data.FakeConnectivity
import sunshine.app.data.FakeHttp
import sunshine.app.data.Scheduler
import sunshine.app.data.TileStore
import sunshine.app.data.demBody
import sunshine.app.data.heightDecoder
import sunshine.app.platform.AndroidStorage
import sunshine.app.platform.RealTasks
import sunshine.app.platform.runMainFor
import sunshine.app.platform.runMainUntil
import sunshine.core.LatLon
import sunshine.core.TileKey
import sunshine.core.tilesAt

/**
 * The crosshair's altitude (INFO-1, TERR-3): from memory in the same frame, fetched also while moving,
 * loading and unknown, a zoom alone, the network's return, NETW-8's retries after a rest elsewhere,
 * and nothing before the first time in front or after `close()`. Real pools over the main looper;
 * the network is the test's ([FakeHttp]), storage Robolectric's.
 */
@RunWith(RobolectricTestRunner::class)
class PointAltitudeTest {
    private val context: Context = ApplicationProvider.getApplicationContext()
    private val clock = FakeClock()
    private val tasks = RealTasks(4, Handler(Looper.getMainLooper()))
    private val http = FakeHttp(clock)
    private val hook = EngineHook()
    private lateinit var network: FakeConnectivity
    private lateinit var connectivity: Connectivity
    private lateinit var scheduler: Scheduler
    private lateinit var tiles: TileStore
    private lateinit var elevation: ElevationStore
    private lateinit var compute: Compute
    private lateinit var camera: FakeCamera
    private lateinit var altitude: PointAltitude

    private fun build(online: Boolean = true, at: LatLon = INTERLAKEN) {
        network = FakeConnectivity(online)
        val platform = EnginePlatform(tasks, 4, clock, http, network, AndroidStorage(context), heightDecoder, hook)
        connectivity = Connectivity(platform)
        scheduler = Scheduler(platform, connectivity)
        tiles = TileStore(platform)
        elevation = ElevationStore(platform, scheduler, tiles, connectivity)
        compute = Compute(platform)
        camera = FakeCamera(at)
        altitude = PointAltitude(platform, camera, elevation, compute, Stats(platform))
    }

    @After
    fun close() {
        if (::altitude.isInitialized) {
            altitude.close()
            compute.close()
            elevation.close()
            scheduler.close()
            tiles.close()
            connectivity.close()
        }
        tasks.shutdown()
    }

    private fun requests(key: TileKey) = http.sent.filter { it.url == ElevationStore.url(key) }

    /** Runs the main thread until the [n]th request for [key] has been sent; it. */
    private fun request(key: TileKey, n: Int = 1): FakeHttp.Exchange {
        runMainUntil { requests(key).size >= n }
        return requests(key)[n - 1]
    }

    /** Answers [exchange] unless the app cancelled it. */
    private fun answerIfOpen(exchange: FakeHttp.Exchange, height: Int) {
        if (!exchange.cancelled) exchange.answer(200, emptyMap(), demBody(height))
    }

    private fun settle() {
        runMainFor(50)
        runMainUntil { tasks.busy.count() == 0 }
    }

    private fun tileOf(p: LatLon): TileKey = tilesAt(p, 12).single()

    @Test
    fun nothingIsFetchedBeforeTheAppIsInFront() {
        build()
        camera.rest(EAST)
        settle()
        assertTrue(http.sent.isEmpty())
        assertNull(altitude.metres.value)
        assertEquals("Altitude …", altitude.text)
    }

    @Test
    fun atRestTheAltitudeLoadsFromItsOneTileAndIsShownInWholeMetres() {
        build()
        altitude.onForeground()
        assertEquals("Altitude …", altitude.text)
        val tile = tileOf(INTERLAKEN)
        assertEquals(TileKey(12, 2137, 1445), tile)
        request(tile).answer(200, emptyMap(), demBody(77))
        runMainUntil { altitude.metres.value != null }
        assertEquals(77.0, altitude.metres.value!!, 1e-9)
        assertEquals("Altitude 77 m", altitude.text)
        settle()
        assertEquals("only the altitude's tile", listOf(ElevationStore.url(tile)), http.urls())
        assertTrue("the altitude is no computation of STEPS 3.3", hook.events.isEmpty())
    }

    @Test
    fun anUnavailableTileMakesTheAltitudeUnknown() {
        build()
        altitude.onForeground()
        request(tileOf(INTERLAKEN)).answer(500)
        runMainUntil { altitude.metres.value != null }
        assertTrue(altitude.metres.value!!.isNaN())
        assertEquals("Altitude unknown", altitude.text)
    }

    @Test
    fun theAltitudeAtAFourTileCornerIsTheMeanOfItsFourPixels() {
        val corner = corner(2138, 1446)
        build(at = corner)
        assertEquals(4, tilesAt(corner, 12).size)
        altitude.onForeground()
        val heights = mapOf(
            TileKey(12, 2137, 1445) to 10,
            TileKey(12, 2138, 1445) to 20,
            TileKey(12, 2137, 1446) to 30,
            TileKey(12, 2138, 1446) to 41
        )
        for ((key, h) in heights) request(key).answer(200, emptyMap(), demBody(h))
        runMainUntil { altitude.metres.value != null }
        assertEquals(25.25, altitude.metres.value!!, 1e-6)
        assertEquals("Altitude 25 m", altitude.text)
    }

    @Test
    fun whileTheCameraMovesTheAltitudeFollowsFromMemoryInTheSameFrame() {
        build()
        altitude.onForeground()
        request(tileOf(INTERLAKEN)).answer(200, emptyMap(), demBody(77))
        runMainUntil { altitude.metres.value != null }
        val near = LatLon(INTERLAKEN.lat + 0.005, INTERLAKEN.lon + 0.005)
        assertEquals(tileOf(INTERLAKEN), tileOf(near))
        camera.move(near)
        assertEquals("no frame of the main thread passed", 77.0, altitude.metres.value!!, 1e-9)
        camera.move(EAST)
        assertNull("a tile not held: loading at once", altitude.metres.value)
        settle()
        assertEquals("the altitude's tile is fetched while the camera moves (VIEW-8, INFO-1)", 1, requests(tileOf(EAST)).size)
        request(tileOf(EAST)).answer(200, emptyMap(), demBody(50))
        runMainUntil { altitude.metres.value != null }
        assertEquals("known before the camera rests", 50.0, altitude.metres.value!!, 1e-9)
        camera.rest(EAST)
        settle()
        assertEquals("the rest fetches nothing more", 1, requests(tileOf(EAST)).size)
        camera.move(INTERLAKEN)
        assertEquals("back over the tile in memory", 77.0, altitude.metres.value!!, 1e-9)
    }

    @Test
    fun aMoveOverTilesNotHeldDropsTheRequestsNotSentAndKeepsTheLastLocations() {
        build()
        altitude.onForeground()
        request(tileOf(INTERLAKEN)).answer(200, emptyMap(), demBody(77))
        runMainUntil { altitude.metres.value != null }
        // Two moves in one frame: the first location's request is never sent.
        camera.move(EAST)
        camera.move(FAR_EAST)
        settle()
        assertTrue(requests(tileOf(EAST)).isEmpty())
        request(tileOf(FAR_EAST)).answer(200, emptyMap(), demBody(50))
        runMainUntil { altitude.metres.value != null }
        assertEquals(50.0, altitude.metres.value!!, 1e-9)
    }

    @Test
    fun anAltitudeLeftUnknownWhileMovingIsDeterminedAgainAtTheRestButNotAtAZoomAlone() {
        build()
        altitude.onForeground()
        request(tileOf(INTERLAKEN)).answer(200, emptyMap(), demBody(77))
        runMainUntil { altitude.metres.value != null }
        camera.move(EAST)
        request(tileOf(EAST)).answer(500)
        runMainUntil { altitude.metres.value != null }
        assertTrue(altitude.metres.value!!.isNaN())
        camera.rest(EAST)
        request(tileOf(EAST), 2).answer(200, emptyMap(), demBody(50))
        runMainUntil { altitude.metres.value?.isNaN() == false }
        assertEquals(50.0, altitude.metres.value!!, 1e-9)

        camera.move(FAR_EAST)
        request(tileOf(FAR_EAST)).answer(500)
        runMainUntil { altitude.metres.value?.isNaN() == true }
        camera.rest(FAR_EAST)
        request(tileOf(FAR_EAST), 2).answer(500)
        runMainUntil { altitude.metres.value?.isNaN() == true && tasks.busy.count() == 0 }
        camera.rest(FAR_EAST, zoom = 13.0)
        settle()
        assertEquals("a zoom alone requests nothing again (INFO-1)", 2, requests(tileOf(FAR_EAST)).size)
        assertTrue(altitude.metres.value!!.isNaN())
    }

    @Test
    fun aZoomAloneChangesNothingAndFetchesNothing() {
        build()
        altitude.onForeground()
        request(tileOf(INTERLAKEN)).answer(200, emptyMap(), demBody(77))
        runMainUntil { altitude.metres.value != null }
        val sent = http.sent.size
        camera.move(INTERLAKEN, zoom = 12.5)
        camera.rest(INTERLAKEN, zoom = 13.0)
        settle()
        assertEquals(sent, http.sent.size)
        assertEquals(77.0, altitude.metres.value!!, 1e-9)
    }

    @Test
    fun aMoveAwayCancelsTheLoadAndOnlyTheNewLocationsAltitudeIsShown() {
        build()
        altitude.onForeground()
        val first = request(tileOf(INTERLAKEN))
        camera.move(EAST)
        camera.rest(EAST)
        val second = request(tileOf(EAST))
        answerIfOpen(first, 77)
        settle()
        assertNull("the old location's altitude is not shown", altitude.metres.value)
        second.answer(200, emptyMap(), demBody(50))
        runMainUntil { altitude.metres.value != null }
        assertEquals(50.0, altitude.metres.value!!, 1e-9)
    }

    @Test
    fun offlineTheAltitudeIsUnknownAndTheNetworksReturnDeterminesItAgain() {
        build(online = false)
        altitude.onForeground()
        runMainUntil { altitude.metres.value != null }
        assertTrue(altitude.metres.value!!.isNaN())
        assertTrue("offline nothing is sent", http.sent.isEmpty())
        network.set(true)
        request(tileOf(INTERLAKEN)).answer(200, emptyMap(), demBody(77))
        runMainUntil { altitude.metres.value?.isNaN() == false }
        assertEquals(77.0, altitude.metres.value!!, 1e-9)
    }

    @Test
    fun aFailedTileIsRequestedAgainWhenTheNetworkReturns() {
        build()
        altitude.onForeground()
        request(tileOf(INTERLAKEN)).answer(500)
        runMainUntil { altitude.metres.value != null }
        network.set(false)
        network.set(true)
        request(tileOf(INTERLAKEN), 2).answer(200, emptyMap(), demBody(77))
        runMainUntil { altitude.metres.value?.isNaN() == false }
        assertEquals(77.0, altitude.metres.value!!, 1e-9)
        assertEquals(2, requests(tileOf(INTERLAKEN)).size)
    }

    @Test
    fun theNetworksReturnLeavesAKnownAltitudeAlone() {
        build()
        altitude.onForeground()
        request(tileOf(INTERLAKEN)).answer(200, emptyMap(), demBody(77))
        runMainUntil { altitude.metres.value != null }
        network.set(false)
        network.set(true)
        settle()
        assertEquals(1, http.sent.size)
        assertEquals(77.0, altitude.metres.value!!, 1e-9)
    }

    @Test
    fun aFailedTileIsRequestedAgainOnlyAfterARestAtAnotherLocation() {
        build()
        altitude.onForeground()
        val tile = tileOf(INTERLAKEN)
        request(tile).answer(500)
        runMainUntil { altitude.metres.value != null }
        camera.move(EAST)
        camera.rest(INTERLAKEN)
        settle()
        assertTrue("back at the same rest: still failed, not requested (NETW-8)", altitude.metres.value!!.isNaN())
        assertEquals(1, requests(tile).size)

        camera.rest(EAST)
        request(tileOf(EAST)).answer(200, emptyMap(), demBody(50))
        runMainUntil { altitude.metres.value?.isNaN() == false }
        camera.rest(INTERLAKEN)
        request(tile, 2).answer(200, emptyMap(), demBody(77))
        runMainUntil { altitude.metres.value == 77.0 }
        assertEquals(2, requests(tile).size)
    }

    @Test
    fun beyondTheMapsLimitTheAltitudeIsUnknownWithoutATile() {
        build(at = LatLon(86.0, 7.0))
        altitude.onForeground()
        assertTrue(altitude.metres.value!!.isNaN())
        settle()
        assertTrue(http.sent.isEmpty())
    }

    @Test
    fun afterCloseNothingChanges() {
        build()
        altitude.onForeground()
        val first = request(tileOf(INTERLAKEN))
        altitude.close()
        assertEquals(0, camera.listening)
        answerIfOpen(first, 77)
        camera.rest(EAST)
        settle()
        assertNull(altitude.metres.value)
        assertTrue(requests(tileOf(EAST)).isEmpty())
    }

    @Test
    fun theTextOfInfo1() {
        assertEquals("Altitude …", altitudeText(null))
        assertEquals("Altitude unknown", altitudeText(Double.NaN))
        assertEquals("Altitude 500 m", altitudeText(500.0))
        assertEquals("Altitude 1234 m", altitudeText(1234.4))
        assertEquals("Altitude 1235 m", altitudeText(1234.6))
        assertEquals("Altitude 1235 m", altitudeText(1234.5))
        assertEquals("Altitude 0 m", altitudeText(-0.4))
        assertEquals("Altitude 4810 m", altitudeText(4809.99))
        assertEquals("…", altitudeValue(null))
        assertEquals("unknown", altitudeValue(Double.NaN))
        assertEquals("568 m", altitudeValue(567.9))
    }

    private companion object {
        val INTERLAKEN = LatLon(46.6863, 7.8632)

        /** About one zoom-12 tile east of Interlaken. */
        val EAST = LatLon(46.6863, 7.9632)

        /** About two zoom-12 tiles east of Interlaken. */
        val FAR_EAST = LatLon(46.6863, 8.0632)

        /** The corner where the zoom-12 tiles x − 1, y − 1 to x, y meet. */
        fun corner(x: Int, y: Int): LatLon {
            val n = 4096.0
            val lat = Math.toDegrees(atan(sinh(PI * (1 - 2 * y / n))))
            return LatLon(lat, x / n * 360.0 - 180.0)
        }
    }
}
