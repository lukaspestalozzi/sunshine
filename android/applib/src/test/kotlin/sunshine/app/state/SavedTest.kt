package sunshine.app.state

import android.os.Bundle
import android.os.Parcel
import androidx.test.core.app.ApplicationProvider
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import sunshine.app.AppGraph
import sunshine.app.platform.RealPlatform
import sunshine.core.Camera
import sunshine.core.LatLon
import sunshine.core.ViewArea

/**
 * What VIEW-4 restores after the platform ended the app: the screen, an open dialog, the area of
 * an open page, the camera, the selected time and the overlay choice, through the platform's
 * parcel; and the router put back from it.
 */
@RunWith(RobolectricTestRunner::class)
class SavedTest {
    private val graph = AppGraph(RealPlatform(ApplicationProvider.getApplicationContext()))
    private val router = graph.router

    private val area = ViewArea(LatLon(46.5935, 7.9091), 12.5, 400.0, 850.0)
    private val camera = Camera(LatLon(46.6863, 7.8632), 13.25)

    /** [bundle] after the platform's parcel, as a process that the platform ended gets it back. */
    private fun parcelled(bundle: Bundle): Bundle {
        val parcel = Parcel.obtain()
        try {
            parcel.writeBundle(bundle)
            parcel.setDataPosition(0)
            return parcel.readBundle(javaClass.classLoader)!!
        } finally {
            parcel.recycle()
        }
    }

    @Test
    fun everyScreenAndDialogComesBackThroughTheParcel() {
        val dialogs: List<Dialog?> =
            listOf(null, Dialog.Date, Dialog.Time, Dialog.Licences, Dialog.DeleteRegion(42)) + Choice.entries.map { Dialog.ChoiceOf(it) }
        for (page in Page.entries) {
            for (dialog in dialogs) {
                for (overlayOn in listOf(false, true)) {
                    val state = SavedState(
                        page = page,
                        dialog = dialog,
                        area = if (page == Page.MAP) null else area,
                        camera = camera,
                        instantMs = 1_750_492_800_000L,
                        overlayOn = overlayOn
                    )
                    assertEquals(state, Saved.decode(parcelled(Saved.encode(state))))
                }
            }
        }
    }

    @Test
    fun aBundleThatIsNotTheAppsStateRestoresNothing() {
        val state = SavedState(Page.SETTINGS, Dialog.Licences, area, camera, 0L, false)
        assertNull(Saved.decode(Bundle()))
        assertNull(Saved.decode(Saved.encode(state).apply { putInt("version", 2) }))
        assertNull(Saved.decode(Saved.encode(state).apply { putString("page", "ABOUT") }))
        assertNull(Saved.decode(Saved.encode(state).apply { putString("dialog", "choice:LANGUAGE") }))
        assertNull(Saved.decode(Saved.encode(state).apply { putDoubleArray("camera", doubleArrayOf(46.0)) }))

        router.open(Page.SEARCH)
        Saved(router, graph.camera, graph.selection, graph.overlay).restore(Bundle())
        assertEquals(Page.SEARCH, router.page.value)
    }

    @Test
    fun theRouterComesBackWithItsPageDialogAndArea() {
        val saved = Saved(router, graph.camera, graph.selection, graph.overlay)
        saved.apply(SavedState(Page.OFFLINE_MAPS, Dialog.DeleteRegion(7), area, camera, 0L, false))
        assertEquals(Page.OFFLINE_MAPS, router.page.value)
        assertEquals(Dialog.DeleteRegion(7), router.dialog.value)
        assertEquals(area, router.area.value)
        val state = saved.state()
        assertEquals(Page.OFFLINE_MAPS, state.page)
        assertEquals(Dialog.DeleteRegion(7), state.dialog)
        assertEquals(area, state.area)

        // Back goes up from the restored page as from one opened by hand, and the map forgets the area.
        router.back()
        router.back()
        assertEquals(Page.SETTINGS, router.page.value)
        router.back()
        assertEquals(Page.MAP, router.page.value)
        assertNull(router.area.value)

        router.restore(Page.MAP, null, area)
        assertNull("the map keeps no area", router.area.value)
    }
}
