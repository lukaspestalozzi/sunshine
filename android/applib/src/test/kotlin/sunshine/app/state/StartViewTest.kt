package sunshine.app.state

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertSame
import org.junit.Test
import sunshine.app.data.StartAt
import sunshine.app.data.StoredSettings
import sunshine.core.Camera
import sunshine.core.LatLon
import sunshine.core.MAX_LATITUDE

/** The start view of a launch (VIEW-9) and what counts as a valid stored view (EARTH-2, the website's decision 35). */
class StartViewTest {
    private val interlaken = Camera(LatLon(46.6863, 7.8632), 12.0)

    @Test
    fun aViewTheMapCanShowIsKeptAsItIs() {
        assertSame(interlaken, validView(interlaken))
        for (view in listOf(
            Camera(LatLon(46.6863, -180.0), 5.0),
            Camera(LatLon(-MAX_LATITUDE, 180.0), 17.0),
            Camera(LatLon(0.0, 0.0), 12.37)
        )) {
            assertSame(view, validView(view))
        }
    }

    @Test
    fun aViewOutsideTheWorldOrTheZoomsIsInvalid() {
        for (view in listOf(
            Camera(LatLon(46.6863, 7.8632), 25.0),
            Camera(LatLon(46.6863, 7.8632), 4.99),
            Camera(LatLon(46.6863, 7.8632), 17.01),
            Camera(LatLon(90.5, 7.8632), 12.0),
            Camera(LatLon(46.6863, 180.5), 12.0),
            Camera(LatLon(46.6863, -181.0), 12.0),
            Camera(LatLon(Double.NaN, 7.8632), 12.0),
            Camera(LatLon(46.6863, Double.POSITIVE_INFINITY), 12.0),
            Camera(LatLon(46.6863, 7.8632), Double.NaN)
        )) {
            assertNull("$view", validView(view))
        }
    }

    @Test
    fun aViewBeyondTheLatitudeLimitMovesToTheNearestValidLatitude() {
        assertEquals(Camera(LatLon(MAX_LATITUDE, 7.8632), 12.0), validView(Camera(LatLon(89.0, 7.8632), 12.0)))
        assertEquals(Camera(LatLon(-MAX_LATITUDE, 7.8632), 12.0), validView(Camera(LatLon(-90.0, 7.8632), 12.0)))
    }

    @Test
    fun theStoredEntryIsReadAsLatitudeLongitudeAndZoom() {
        assertEquals(interlaken, lastViewOfEntry("46.6863,7.8632,12.0"))
        assertEquals(Camera(LatLon(MAX_LATITUDE, 7.8632), 12.0), lastViewOfEntry("89,7.8632,12"))
        for (entry in listOf(null, 46.6863, "", "46.6863,7.8632", "46.6863,7.8632,12,1", "north,7.8632,12", "46.6863,7.8632,25")) {
            assertNull("$entry", lastViewOfEntry(entry))
        }
    }

    @Test
    fun theStartViewFollowsStartAt() {
        val lauterbrunnen = Camera(LatLon(46.5935, 7.9091), 13.0)
        assertEquals(lauterbrunnen, startCamera(StoredSettings(lastView = lauterbrunnen)))
        assertEquals(lauterbrunnen, startCamera(StoredSettings(startAt = StartAt.MY_LOCATION), lauterbrunnen))
        assertEquals(ALPS_OVERVIEW, startCamera(StoredSettings(startAt = StartAt.ALPS_OVERVIEW), lauterbrunnen))
        assertEquals(ALPS_OVERVIEW, startCamera(StoredSettings()))
        // The website's decision 35: a stored zoom of 25 is invalid, so the Alps overview shows.
        assertEquals(ALPS_OVERVIEW, startCamera(StoredSettings(lastView = Camera(lauterbrunnen.center, 25.0))))
        assertEquals(Camera(LatLon(46.8182, 8.2275), 10.0), ALPS_OVERVIEW)
    }
}
