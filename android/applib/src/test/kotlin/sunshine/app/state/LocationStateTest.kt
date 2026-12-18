package sunshine.app.state

import android.app.Activity
import android.content.Context
import androidx.activity.ComponentActivity
import androidx.test.core.app.ApplicationProvider
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RobolectricTestRunner
import org.robolectric.android.controller.ActivityController
import sunshine.app.data.FakeClock
import sunshine.app.platform.Access
import sunshine.app.platform.Cancellable
import sunshine.app.platform.Clock
import sunshine.app.platform.DeviceState
import sunshine.app.platform.LocationSource
import sunshine.app.platform.Platform
import sunshine.app.platform.Position
import sunshine.app.platform.RealPlatform
import sunshine.app.testhook.PositionRequest
import sunshine.app.testhook.TestHook

/**
 * The user's position (POS-1 to POS-5): the button's states, the freshness on the app's clock,
 * the updates by the foreground and the map screen, the access dialog's outcomes and the notices.
 */
@RunWith(RobolectricTestRunner::class)
class LocationStateTest {
    private val context: Context = ApplicationProvider.getApplicationContext()
    private val clock = FakeClock()
    private val source = FakeLocation()
    private val device = FakeDevice()
    private val hook = RecordingHook()
    private val platform: Platform = object : Platform by RealPlatform(context) {
        override val clock: Clock = this@LocationStateTest.clock
        override val location: LocationSource = source
        override val device: DeviceState = this@LocationStateTest.device
        override val hook: TestHook = this@LocationStateTest.hook
    }
    private val controller: ActivityController<ComponentActivity> = Robolectric.buildActivity(ComponentActivity::class.java).setup()
    private val activity: ComponentActivity get() = controller.get()
    private val state = LocationState(platform)
    private val centred = ArrayList<Position>()

    private val here = Position(46.6863, 7.8632, 12.0)
    private val there = Position(46.7, 7.9, 30.0)

    @After
    fun end() {
        state.close()
        controller.pause().stop().destroy()
    }

    /** The app in the foreground with the map screen shown. */
    private fun onMap() {
        state.onForeground()
        state.mapVisible(true)
    }

    private fun tap() = state.tap(activity) { centred += it }

    @Test
    fun theButtonStartsIdleWithoutAPositionAndAsksNothing() {
        onMap()
        assertEquals(LocationMode.IDLE, state.mode.value)
        assertNull(state.position.value)
        assertFalse(state.fresh.value)
        assertTrue(source.asks.isEmpty())
    }

    @Test
    fun updatesRunWithAccessInTheForegroundOnTheMapOnly() {
        source.access = Access.PRECISE
        state.onForeground()
        assertFalse(state.receiving)
        state.mapVisible(true)
        assertTrue(state.receiving)
        assertEquals(1, hook.requested.size)
        state.mapVisible(false)
        assertFalse(state.receiving)
        assertEquals(1, hook.stopped)
        state.mapVisible(true)
        state.onBackground()
        assertFalse(state.receiving)
        assertEquals(0, source.running)
        state.onForeground()
        assertTrue(state.receiving)
        assertEquals(1, source.running)
    }

    @Test
    fun noUpdatesWithoutAccess() {
        onMap()
        assertFalse(state.receiving)
        assertTrue(hook.requested.isEmpty())
    }

    @Test
    fun aTapFromIdleWaitsAndASecondTapStopsWaiting() {
        source.access = Access.PRECISE
        onMap()
        tap()
        assertEquals(LocationMode.WAITING, state.mode.value)
        tap()
        assertEquals(LocationMode.IDLE, state.mode.value)
        assertNull(state.notice.value)
    }

    @Test
    fun aPositionMakesTheButtonReadyFromEveryStateAndATapCentresAtOnce() {
        source.access = Access.PRECISE
        onMap()
        source.report(here)
        assertEquals(LocationMode.READY, state.mode.value)
        assertEquals(here, state.position.value)
        assertTrue(state.fresh.value)
        assertEquals(listOf(here), hook.taken)
        tap()
        assertEquals(listOf(here), centred)
        assertEquals(LocationMode.READY, state.mode.value)
    }

    @Test
    fun aPositionIsFreshFor30sThenOldAndTheButtonIdle() {
        source.access = Access.PRECISE
        onMap()
        source.report(here)
        clock.advance(LocationState.FRESH_MS - 1)
        assertTrue(state.fresh.value)
        assertEquals(LocationMode.READY, state.mode.value)
        clock.advance(1)
        assertFalse(state.fresh.value)
        assertEquals(LocationMode.IDLE, state.mode.value)
        assertEquals(here, state.position.value)
    }

    @Test
    fun aNewPositionStartsItsOwnFreshness() {
        source.access = Access.PRECISE
        onMap()
        source.report(here)
        clock.advance(20_000)
        source.report(there)
        clock.advance(20_000)
        assertTrue(state.fresh.value)
        assertEquals(there, state.position.value)
        clock.advance(10_000)
        assertFalse(state.fresh.value)
    }

    @Test
    fun atMostOnePositionASecondIsTaken() {
        source.access = Access.PRECISE
        onMap()
        source.report(here)
        clock.advance(999)
        source.report(there)
        assertEquals(here, state.position.value)
        clock.advance(1)
        source.report(there)
        assertEquals(there, state.position.value)
        assertEquals(listOf(here, there), hook.taken)
    }

    @Test
    fun theBackgroundMakesThePositionOldAndAReturnKeepsItOld() {
        source.access = Access.PRECISE
        onMap()
        source.report(here)
        state.onBackground()
        assertFalse(state.fresh.value)
        assertEquals(LocationMode.IDLE, state.mode.value)
        state.onForeground()
        assertEquals(here, state.position.value)
        assertFalse(state.fresh.value)
    }

    @Test
    fun aPositionReportedWhileStoppedIsNotTaken() {
        source.access = Access.PRECISE
        onMap()
        val late = source.listener!!
        state.mapVisible(false)
        late(here)
        assertNull(state.position.value)
        assertTrue(hook.taken.isEmpty())
    }

    @Test
    fun accessWithdrawnInTheBackgroundRemovesTheDotSilentlyAtTheReturn() {
        source.access = Access.PRECISE
        onMap()
        source.report(here)
        state.onBackground()
        source.access = Access.NONE
        state.onForeground()
        assertNull(state.position.value)
        assertEquals(LocationMode.IDLE, state.mode.value)
        assertNull(state.notice.value)
        assertFalse(state.receiving)
        assertTrue(source.asks.isEmpty())
    }

    @Test
    fun aTapWithoutAccessAsksAndAllowedAccessGoesOnAsATap() {
        onMap()
        tap()
        assertEquals(1, source.asks.size)
        assertEquals(LocationMode.IDLE, state.mode.value)
        source.answer(Access.PRECISE)
        assertTrue(state.receiving)
        assertEquals(LocationMode.WAITING, state.mode.value)
        assertNull(state.notice.value)
    }

    @Test
    fun approximateAccessAllowedInTheDialogShowsTheApproximateNotice() {
        onMap()
        tap()
        source.answer(Access.APPROXIMATE)
        assertEquals(LocationMode.WAITING, state.mode.value)
        assertEquals(LocationNoticeKind.APPROXIMATE, state.notice.value?.kind)
    }

    @Test
    fun aRefusalThatThePlatformWouldAskAgainShowsNothing() {
        onMap()
        tap()
        source.wouldAsk = true
        source.answer(Access.NONE)
        assertNull(state.notice.value)
        assertEquals(LocationMode.IDLE, state.mode.value)
    }

    @Test
    fun aRefusalThatThePlatformRemembersShowsTheRefusedNotice() {
        onMap()
        tap()
        source.wouldAsk = false
        source.answer(Access.NONE)
        assertEquals("Location access is off for Sunshine.", state.notice.value?.text)
        state.noticeAction()
        assertNull(state.notice.value)
        assertEquals(listOf("app"), device.opened)
    }

    @Test
    fun aSecondTapWhileTheDialogIsOpenAsksNoMore() {
        onMap()
        tap()
        tap()
        assertEquals(1, source.asks.size)
        source.answer(Access.PRECISE)
        tap()
        assertEquals(LocationMode.IDLE, state.mode.value)
    }

    @Test
    fun aTapWithLocationSwitchedOffShowsTheNoticeAndDoesNotWait() {
        source.access = Access.PRECISE
        source.on = false
        onMap()
        tap()
        assertEquals(LocationMode.IDLE, state.mode.value)
        assertEquals("Location is switched off.", state.notice.value?.text)
        state.noticeAction()
        assertEquals(listOf("location"), device.opened)
    }

    @Test
    fun eachTapWithApproximateAccessShowsTheNoticeAgain() {
        source.access = Access.APPROXIMATE
        onMap()
        tap()
        val first = state.notice.value
        assertEquals(LocationNoticeKind.APPROXIMATE, first?.kind)
        assertEquals(LocationMode.WAITING, state.mode.value)
        tap()
        val second = state.notice.value
        assertNotNull(second)
        assertTrue(second != first)
    }

    @Test
    fun aNoticeGoesAfter8sOrStaysWithAScreenReader() {
        source.access = Access.APPROXIMATE
        onMap()
        tap()
        clock.advance(LocationState.NOTICE_MS - 1)
        assertNotNull(state.notice.value)
        clock.advance(1)
        assertNull(state.notice.value)

        device.screenReader = true
        tap()
        clock.advance(60_000)
        assertNotNull(state.notice.value)
        state.dismissNotice()
        assertNull(state.notice.value)
    }

    @Test
    fun aNewNoticeReplacesTheOldAndHasItsOwnTime() {
        source.access = Access.APPROXIMATE
        onMap()
        tap()
        clock.advance(5_000)
        tap()
        clock.advance(5_000)
        assertNotNull(state.notice.value)
        clock.advance(3_000)
        assertNull(state.notice.value)
    }

    @Test
    fun aLaunchAfterBackStartsIdleWithoutAPositionOrANotice() {
        // Back ends the activity, but the process and the graph live on; the next start is a launch
        // (STATE-3: the button idle; POS-4: no dot before the first position after the launch).
        source.access = Access.APPROXIMATE
        onMap()
        state.launch()
        source.report(here)
        clock.advance(LocationState.FRESH_MS)
        tap()
        assertEquals(LocationMode.WAITING, state.mode.value)
        assertEquals(here, state.position.value)
        assertNotNull(state.notice.value)
        state.mapVisible(false)
        state.onBackground()

        state.launch()
        state.onForeground()
        state.mapVisible(true)
        assertEquals(LocationMode.IDLE, state.mode.value)
        assertNull(state.position.value)
        assertFalse(state.fresh.value)
        assertNull(state.notice.value)
        assertTrue("no timer of the last launch is left", clock.pending().none { it.startsWith("location:") })
        clock.advance(LocationState.MIN_INTERVAL_MS)
        source.report(there)
        assertEquals(LocationMode.READY, state.mode.value)
        assertEquals(there, state.position.value)
    }

    @Test
    fun closingStopsEverything() {
        source.access = Access.PRECISE
        onMap()
        source.report(here)
        state.close()
        assertFalse(state.receiving)
        assertEquals(0, source.running)
        assertTrue(clock.pending().isEmpty())
    }

    /** A location source whose access, switch and positions the test sets. */
    private class FakeLocation : LocationSource {
        var access = Access.NONE
        var on = true
        var wouldAsk = true
        var listener: ((Position) -> Unit)? = null
        var running = 0
        val asks = ArrayList<(Access) -> Unit>()

        override fun access(): Access = access

        override fun wouldAsk(activity: Activity): Boolean = wouldAsk

        override fun ask(activity: ComponentActivity, onAnswer: (Access) -> Unit) {
            asks += onAnswer
        }

        /** The platform's dialog answered with [given]. */
        fun answer(given: Access) {
            access = given
            asks.removeAt(0)(given)
        }

        override fun switchedOn(): Boolean = on

        override fun start(onPosition: (Position) -> Unit): Cancellable {
            listener = onPosition
            running++
            return Cancellable {
                running--
                listener = null
            }
        }

        fun report(p: Position) = listener!!(p)
    }

    private class FakeDevice : DeviceState {
        var screenReader = false
        val opened = ArrayList<String>()

        override fun reducedMotion(): Boolean = false

        override fun screenReaderOn(): Boolean = screenReader

        override fun keepScreenOn(activity: Activity, on: Boolean) {}

        override fun open(address: String) {
            opened += address
        }

        override fun openAppSettings() {
            opened += "app"
        }

        override fun openLocationSettings() {
            opened += "location"
        }

        override fun notificationsAllowed(): Boolean = true

        override fun askNotifications(activity: ComponentActivity) {}
    }

    private class RecordingHook : TestHook {
        val requested = ArrayList<PositionRequest>()
        var stopped = 0
        val taken = ArrayList<Position>()

        override fun positionsRequested(request: PositionRequest, atMs: Long) {
            requested += request
        }

        override fun positionsStopped(atMs: Long) {
            stopped++
        }

        override fun positionTaken(latDeg: Double, lonDeg: Double, accuracyM: Double?, atMs: Long) {
            taken += Position(latDeg, lonDeg, accuracyM)
        }
    }
}
