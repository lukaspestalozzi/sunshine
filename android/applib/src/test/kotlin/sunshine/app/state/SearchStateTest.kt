package sunshine.app.state

import android.content.Context
import androidx.test.core.app.ApplicationProvider
import org.json.JSONObject
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import sunshine.app.data.Connectivity
import sunshine.app.data.FakeClock
import sunshine.app.data.FakeConnectivity
import sunshine.app.data.FakeHttp
import sunshine.app.data.Photon
import sunshine.app.data.Places
import sunshine.app.data.QueuedTasks
import sunshine.app.data.ReuseSearches
import sunshine.app.data.SavedAnswer
import sunshine.app.data.Scheduler
import sunshine.app.data.Settings
import sunshine.app.data.SettingsFormat
import sunshine.app.data.StoredSettings
import sunshine.app.platform.Clock
import sunshine.app.platform.ConnectivitySource
import sunshine.app.platform.HttpEngine
import sunshine.app.platform.Platform
import sunshine.app.platform.RealPlatform
import sunshine.app.platform.Tasks
import sunshine.core.Camera
import sunshine.core.LatLon
import sunshine.core.Place

/**
 * The search (FIND-1 to FIND-7, NETW-7) over the app's own services: its Photon through the
 * scheduler to a network that the test answers, its saved places on Robolectric's storage, its
 * settings, its router and camera; time moves only on the test's clock.
 */
@RunWith(RobolectricTestRunner::class)
class SearchStateTest {
    private val context: Context = ApplicationProvider.getApplicationContext()
    private val clock = FakeClock()
    private val tasks = QueuedTasks()
    private val http = FakeHttp(clock)
    private val network = FakeConnectivity(true)
    private val platform: Platform = object : Platform by RealPlatform(context) {
        override val clock: Clock = this@SearchStateTest.clock
        override val tasks: Tasks = this@SearchStateTest.tasks
        override val http: HttpEngine = this@SearchStateTest.http
        override val connectivity: ConnectivitySource = network
    }
    private val interlaken = LatLon(46.6863, 7.8632)

    private lateinit var settings: Settings
    private lateinit var connectivity: Connectivity
    private lateinit var scheduler: Scheduler
    private lateinit var photon: Photon
    private lateinit var places: Places
    private lateinit var camera: CameraState
    private lateinit var router: Router
    private lateinit var search: SearchState

    @Before
    fun build() {
        val file = platform.storage.preferences(SettingsFormat.PREFERENCES)
        SettingsFormat.write(file.edit().clear(), SettingsFormat.toEntries(StoredSettings(lastView = Camera(interlaken, 12.0)))).commit()
        settings = Settings(platform)
        connectivity = Connectivity(platform)
        scheduler = Scheduler(platform, connectivity)
        photon = Photon(platform, scheduler)
        places = Places(platform)
        camera = CameraState(platform, settings, LocationState(platform))
        camera.setViewSize(400.0, 850.0)
        camera.launch()
        router = Router(camera)
        search = SearchState(platform, photon, places, settings, connectivity, router, camera)
        settle()
    }

    @After
    fun close() {
        for (service in listOf(search, router, camera, places, photon, scheduler, connectivity, settings)) service.close()
    }

    private fun settle() = tasks.runAll()

    /** Opens `Search` from the map, as the search pill does, and starts its session as the page does. */
    private fun openPage(): Any {
        router.open(Page.SEARCH)
        return search.open().also { settle() }
    }

    /** Types [text] one character at a time, each a change of the text (step 84), all at one instant. */
    private fun typeChars(text: String) {
        val start = search.text.value
        for (i in 1..text.length) {
            search.type(start + text.substring(0, i))
            settle()
        }
    }

    private fun advance(ms: Long) = clock.advance(ms) { settle() }

    private fun feature(obj: String, lat: Double, lon: Double, name: String, city: String = "Grindelwald"): Map<String, Any?> = linkedMapOf(
        "type" to "Feature",
        "geometry" to linkedMapOf("type" to "Point", "coordinates" to listOf(lon, lat)),
        "properties" to linkedMapOf(
            "osm_type" to obj.substring(0, 1),
            "osm_id" to obj.substring(1).toLong(),
            "osm_key" to "natural",
            "osm_value" to "peak",
            "name" to name,
            "city" to city,
            "state" to "Bern",
            "countrycode" to "CH"
        )
    )

    private val eiger = feature("N1", 46.57763, 8.00547, "Eiger")
    private val eigerstrasse = feature("W2", 46.68377, 7.84393, "Eigerstrasse", "Interlaken")

    private fun body(vararg features: Map<String, Any?>): String =
        JSONObject(linkedMapOf("type" to "FeatureCollection", "features" to features.toList())).toString()

    private fun answerLast(body: String, status: Int = 200) {
        http.last().answer(status, mapOf("Content-Type" to "application/json"), body.toByteArray(Charsets.UTF_8))
        settle()
    }

    private fun titles(): List<String> = search.results.value.map { it.title }

    /** Saves an answer as an earlier search did, received [ageMs] ago. */
    private fun saved(text: String, ageMs: Long, vararg features: Map<String, Any?>) {
        places.save(text, LatLon(46.7, 7.9), features.toList(), body(*features), clock.now - ageMs)
        settle()
    }

    private fun savedAnswer(text: String): SavedAnswer? {
        var found: SavedAnswer? = null
        places.answer(text, LatLon(46.7, 7.9)) { found = it }
        settle()
        return found
    }

    @Test
    fun theFieldIsEmptyAtEachOpeningAndAnEmptyTextShowsNothing() {
        val first = openPage()
        assertEquals("", search.text.value)
        assertEquals(emptyList<Place>(), search.results.value)
        assertNull(search.notice.value)
        assertFalse(search.noneFound.value)
        typeChars("eiger")
        search.leave(first)
        router.back()
        openPage()
        assertEquals("", search.text.value)
        assertEquals(emptyList<Place>(), search.results.value)
        assertFalse(search.noneFound.value)
        advance(5_000)
        assertEquals(emptyList<String>(), http.urls())
    }

    @Test
    fun theRequestIsSentOncePausedAfterTheLastChangeToTheCoresPhotonAddress() {
        openPage()
        typeChars("Kleine  Scheidegg ")
        advance(PAUSE - 1)
        assertEquals(emptyList<String>(), http.urls())
        assertNull(search.notice.value)
        advance(1)
        // NETW-7: trimmed, collapsed, lower case; the bias of the map centre at the opening, rounded; 10 results; no language.
        assertEquals(listOf("https://photon.komoot.io/api/?q=kleine%20scheidegg&lat=46.7&lon=7.9&limit=10"), http.urls())
        assertEquals(SearchState.SEARCHING, search.notice.value)
        assertFalse(search.noneFound.value)
    }

    @Test
    fun aChangeOfTheTextCancelsTheRunningRequestSoThatOneRunsAtATime() {
        openPage()
        typeChars("eig")
        advance(PAUSE)
        assertEquals(1, http.open().size)
        typeChars("e")
        assertTrue(http.sent[0].cancelled)
        assertEquals(0, http.open().size)
        assertNull(search.notice.value)
        advance(PAUSE)
        assertEquals(1, http.open().size)
        assertTrue(http.last().url.contains("q=eige&"))
    }

    @Test
    fun theAnswerReplacesTheSavedMatchesInPhotonsOrderAndIsSaved() {
        saved("eigerstrasse", 40L * DAY, eigerstrasse)
        openPage()
        typeChars("eig")
        // The saved match at once, before the pause.
        assertEquals(listOf("Eigerstrasse"), titles())
        advance(PAUSE)
        assertEquals(listOf("Eigerstrasse"), titles())
        assertEquals(SearchState.SEARCHING, search.notice.value)
        answerLast(body(eiger, eigerstrasse))
        assertEquals(listOf("Eiger", "Eigerstrasse"), titles())
        assertNull(search.notice.value)
        assertFalse(search.noneFound.value)
        assertEquals("16 km", search.distance(search.results.value[0]))
        val saved = savedAnswer("eig")!!
        assertEquals(clock.now, saved.receivedMs)
        assertEquals(listOf("Eiger", "Eigerstrasse"), saved.places.map { it.title })
    }

    @Test
    fun anEmptyAnswerShowsNoPlacesFoundButNotWhileTheRequestRuns() {
        saved("eigerstrasse", 40L * DAY, eigerstrasse)
        openPage()
        typeChars("zzz")
        advance(PAUSE)
        assertFalse(search.noneFound.value)
        answerLast(body())
        assertEquals(emptyList<String>(), titles())
        assertTrue(search.noneFound.value)
        assertNull(search.notice.value)
        // An empty answer replaces the saved matches too (the website's decision 29).
        search.type("eig")
        settle()
        advance(PAUSE)
        answerLast(body())
        assertEquals(emptyList<String>(), titles())
        assertTrue(search.noneFound.value)
    }

    @Test
    fun belowThreeCharactersOnlineTheSavedMatchesShowWithoutARequest() {
        saved("eigerstrasse", 40L * DAY, eigerstrasse)
        openPage()
        typeChars("ei")
        advance(10_000)
        assertEquals(emptyList<String>(), http.urls())
        assertEquals(listOf("Eigerstrasse"), titles())
        search.type("zz")
        settle()
        assertEquals(emptyList<String>(), titles())
        assertFalse(search.noneFound.value)
        assertNull(search.notice.value)
    }

    @Test
    fun aSavedAnswerYoungerThanReuseSearchesForIsShownWithoutARequest() {
        saved("eiger", 29L * DAY, eiger, eigerstrasse)
        openPage()
        typeChars("EIGER")
        advance(PAUSE)
        assertEquals(emptyList<String>(), http.urls())
        assertEquals(listOf("Eiger", "Eigerstrasse"), titles())
        assertNull(search.notice.value)
    }

    @Test
    fun anOlderSavedAnswerIsAskedAgain() {
        settings.update { it.copy(reuseSearches = ReuseSearches.HOUR_1) }
        saved("eiger", 2L * HOUR, eiger)
        openPage()
        typeChars("eiger")
        advance(PAUSE)
        assertEquals(1, http.urls().size)
        // Meanwhile the saved places that match.
        assertEquals(listOf("Eiger"), titles())
        assertEquals(SearchState.SEARCHING, search.notice.value)
    }

    @Test
    fun offlineTheSavedPlacesShowWithTheNoticeAndNoRequest() {
        saved("eigerstrasse", 1L * DAY, eigerstrasse)
        network.set(false)
        settle()
        openPage()
        assertNull(search.notice.value)
        typeChars("eig")
        advance(10_000)
        assertEquals(emptyList<String>(), http.urls())
        assertEquals(SearchState.OFFLINE, search.notice.value)
        assertEquals(listOf("Eigerstrasse"), titles())
        assertFalse(search.noneFound.value)
        search.type("zzz")
        settle()
        assertEquals(emptyList<String>(), titles())
        assertTrue(search.noneFound.value)
        // An empty text shows nothing offline too.
        search.clear()
        settle()
        assertNull(search.notice.value)
        assertFalse(search.noneFound.value)
        assertEquals("", search.text.value)
    }

    @Test
    fun aFailedRequestShowsTheSavedPlacesAndIsNotRetriedUntilTheTextChangesOrTheDeviceIsOnlineAgain() {
        saved("eigerstrasse", 40L * DAY, eigerstrasse)
        openPage()
        typeChars("eig")
        advance(PAUSE)
        answerLast("oops", status = 500)
        assertEquals(SearchState.UNAVAILABLE, search.notice.value)
        assertEquals(listOf("Eigerstrasse"), titles())
        assertFalse(search.noneFound.value)
        advance(120_000)
        assertEquals(1, http.urls().size)
        network.set(false)
        settle()
        assertEquals(SearchState.OFFLINE, search.notice.value)
        network.set(true)
        settle()
        assertNull(search.notice.value)
        advance(PAUSE)
        assertEquals(2, http.urls().size)
        answerLast(body(eiger))
        assertEquals(listOf("Eiger"), titles())
    }

    @Test
    fun aFailureWithoutMatchingSavedPlacesShowsNoPlacesFound() {
        openPage()
        typeChars("zzz")
        advance(PAUSE)
        http.last().fail()
        settle()
        assertEquals(SearchState.UNAVAILABLE, search.notice.value)
        assertTrue(search.noneFound.value)
    }

    @Test
    fun goingOfflineStopsTheRunningRequest() {
        openPage()
        typeChars("eig")
        advance(PAUSE)
        network.set(false)
        settle()
        assertTrue(http.sent.single().cancelled)
        assertEquals(SearchState.OFFLINE, search.notice.value)
    }

    @Test
    fun coordinatesShowTheirOneEntryWithoutARequest() {
        openPage()
        typeChars("46.5935, 7.9091")
        advance(10_000)
        assertEquals(emptyList<String>(), http.urls())
        assertEquals(1, search.results.value.size)
        val entry = search.results.value.single()
        assertEquals("46.5935, 7.9091", entry.title)
        assertEquals(LatLon(46.5935, 7.9091), entry.position)
        assertNull(search.notice.value)
        assertFalse(search.noneFound.value)
        network.set(false)
        settle()
        assertEquals(1, search.results.value.size)
        assertEquals(SearchState.OFFLINE, search.notice.value)
    }

    @Test
    fun theDistanceAndTheBiasUseTheMapCentreAtTheOpening() {
        openPage()
        // The camera moves while the page is open (it cannot by the user): the opening's centre stays.
        camera.moveTo(Camera(LatLon(46.0, 7.0), 12.0))
        typeChars("eig")
        advance(PAUSE)
        assertTrue(http.last().url.endsWith("&lat=46.7&lon=7.9&limit=10"))
        answerLast(body(eigerstrasse))
        assertEquals("1.5 km", search.distance(search.results.value.single()))
    }

    @Test
    fun choosingAnEntryCentresTheMapOnItAtOnceAndClosesThePage() {
        openPage()
        typeChars("eiger")
        advance(PAUSE)
        answerLast(body(eiger))
        val chosen = search.results.value.single()
        search.choose(chosen)
        assertEquals(Page.MAP, router.page.value)
        assertEquals(chosen.position.lat, camera.camera.value.center.lat, 1e-9)
        assertEquals(chosen.position.lon, camera.camera.value.center.lon, 1e-9)
        // Without an extent the zoom stays within 13 to 17.
        assertEquals(13.0, camera.camera.value.zoom, 1e-9)
    }

    @Test
    fun leavingThePageStopsItsWorkAndEmptiesTheField() {
        val session = openPage()
        typeChars("eig")
        advance(PAUSE)
        search.leave(session)
        assertTrue(http.sent.single().cancelled)
        assertEquals("", search.text.value)
        assertEquals(emptyList<Place>(), search.results.value)
        // A stale leave of an earlier session changes nothing of a new one.
        val next = openPage()
        typeChars("eiger")
        search.leave(session)
        assertEquals("eiger", search.text.value)
        search.leave(next)
        assertEquals("", search.text.value)
    }

    @Test
    fun anAnswerToAnEarlierTextIsDropped() {
        openPage()
        typeChars("eig")
        advance(PAUSE)
        val first = http.last()
        typeChars("x")
        // The first was cancelled; an answer to it changes nothing.
        assertTrue(first.cancelled)
        assertEquals(emptyList<String>(), titles())
    }

    @Test
    fun clearingTheSavedPlacesWhileTheSearchShowsThemFindsThemAgain() {
        saved("eigerstrasse", 40L * DAY, eigerstrasse)
        network.set(false)
        settle()
        openPage()
        typeChars("eig")
        assertEquals(listOf("Eigerstrasse"), titles())
        places.clear {}
        settle()
        assertEquals(emptyList<String>(), titles())
        assertTrue(search.noneFound.value)
    }

    private companion object {
        const val PAUSE = SearchState.PAUSE_MS
        const val HOUR = 3_600_000L
        const val DAY = 24 * HOUR
    }
}
