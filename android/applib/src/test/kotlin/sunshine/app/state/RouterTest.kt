package sunshine.app.state

import androidx.test.core.app.ApplicationProvider
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import sunshine.app.AppGraph
import sunshine.app.data.StartAt
import sunshine.app.data.StoredSettings
import sunshine.app.platform.RealPlatform
import sunshine.core.Camera
import sunshine.core.LatLon

/** The screens and dialogs of VIEW-1 and back (VIEW-2, VIEW-3), and the start view (VIEW-9). */
@RunWith(RobolectricTestRunner::class)
class RouterTest {
    private val graph = AppGraph(RealPlatform(ApplicationProvider.getApplicationContext()))
    private val router = graph.router

    @Test
    fun theAppStartsOnTheMapWithoutADialog() {
        assertEquals(Page.MAP, router.page.value)
        assertNull(router.dialog.value)
        assertNull(router.area.value)
    }

    @Test
    fun backGoesUpOneLevelAndAnswersFalseOnTheMap() {
        router.open(Page.SETTINGS)
        router.open(Page.OFFLINE_MAPS)
        assertTrue(router.back())
        assertEquals(Page.SETTINGS, router.page.value)
        router.open(Page.CUSTOM_RESOLUTION)
        assertTrue(router.back())
        assertEquals(Page.SETTINGS, router.page.value)
        assertTrue(router.back())
        assertEquals(Page.MAP, router.page.value)
        assertFalse(router.back())
        assertEquals(Page.MAP, router.page.value)
        router.open(Page.SEARCH)
        assertTrue(router.back())
        assertEquals(Page.MAP, router.page.value)
    }

    @Test
    fun backClosesADialogFirst() {
        router.open(Page.SETTINGS)
        router.openDialog(Dialog.ChoiceOf(Choice.COORDINATES))
        assertEquals(Dialog.ChoiceOf(Choice.COORDINATES), router.dialog.value)
        assertTrue(router.back())
        assertNull(router.dialog.value)
        assertEquals(Page.SETTINGS, router.page.value)
        router.openDialog(Dialog.Licences)
        router.closeDialog()
        assertNull(router.dialog.value)
    }

    @Test
    fun aDialogOnTheMapIsClosedByBack() {
        router.openDialog(Dialog.Date)
        assertTrue(router.back())
        assertNull(router.dialog.value)
        assertFalse(router.back())
    }

    @Test
    fun openingAPageClosesTheDialog() {
        router.openDialog(Dialog.Time)
        router.open(Page.SEARCH)
        assertNull(router.dialog.value)
    }

    @Test
    fun thePagesKeepTheMapViewOfTheirOpeningAndTheMapForgetsIt() {
        router.open(Page.SETTINGS)
        assertEquals(graph.camera.area.value, router.area.value)
        router.open(Page.OFFLINE_MAPS)
        assertEquals(graph.camera.area.value, router.area.value)
        router.back()
        router.back()
        assertNull(router.area.value)
    }

    @Test
    fun theStartViewIsTheLastViewOrTheAlpsOverview() {
        val interlaken = Camera(LatLon(46.6863, 7.8632), 12.0)
        assertEquals(ALPS_OVERVIEW, startCamera(StoredSettings()))
        assertEquals(Camera(LatLon(46.8182, 8.2275), 10.0), ALPS_OVERVIEW)
        assertEquals(interlaken, startCamera(StoredSettings(lastView = interlaken)))
        assertEquals(interlaken, startCamera(StoredSettings(lastView = interlaken, startAt = StartAt.MY_LOCATION)))
        assertEquals(ALPS_OVERVIEW, startCamera(StoredSettings(lastView = interlaken, startAt = StartAt.ALPS_OVERVIEW)))
        assertEquals(ALPS_OVERVIEW, graph.camera.camera.value)
    }
}
