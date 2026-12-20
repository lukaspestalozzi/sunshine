package sunshine.app.state

import androidx.activity.ComponentActivity
import androidx.compose.runtime.State
import androidx.compose.runtime.mutableStateOf
import java.lang.ref.WeakReference
import sunshine.app.data.AppService
import sunshine.app.platform.Access
import sunshine.app.platform.AndroidLocation
import sunshine.app.platform.Cancellable
import sunshine.app.platform.Platform
import sunshine.app.platform.Position
import sunshine.app.testhook.PositionRequest

/** The location button's states (POS-1). */
enum class LocationMode { IDLE, WAITING, READY }

/** The location notices (POS-2), each with its text and where its `Settings` action leads. */
enum class LocationNoticeKind(val text: String, val opensLocationSettings: Boolean) {
    /** Access refused for good: the action opens the app's page in the system settings. */
    REFUSED("Location access is off for Sunshine.", opensLocationSettings = false),

    /** The device's location is switched off: the action opens the location settings. */
    SWITCHED_OFF("Location is switched off.", opensLocationSettings = true),

    /** Approximate access only: the action opens the app's page, where precise access is allowed. */
    APPROXIMATE("Approximate location only. Allow precise location for your exact position.", opensLocationSettings = false)
}

/** A location notice shown now: its kind, and its number, so that a notice shown again is a new one (POS-3). */
data class LocationNotice(val kind: LocationNoticeKind, val serial: Int) {
    val text: String get() = kind.text
}

/**
 * The user's position (POS-1 to POS-5, ANDROID-2, PRIVACY-2): the location button's state, the
 * latest position, its freshness, and the location notices.
 *
 * - **Updates** (POS-5) run while the app has location access, is in the foreground and shows the
 *   map screen ([mapVisible]): never in the background, with the screen off (the activity stops)
 *   or on a page. Not only after a tap: the map shows the position while access is allowed
 *   (POS-4). At most one position a second is taken, by the app's clock: a position that arrives
 *   sooner after the last taken one is dropped (the platform's own interval stands before it).
 * - **Freshness** (POS-4): a taken position is fresh for [FRESH_MS] (the website's decision 3:
 *   30 s), by a timer on the app's clock; then old, and a ready button turns idle. Going to the
 *   background makes the last position old at once, so that a return shows it old until a new one
 *   arrives. The device's last known position is never used: there is no position before the
 *   first one taken after the launch ([launch] forgets the one of an earlier launch).
 * - **The button** (POS-1): a fresh position makes it ready from every state. A tap moves it from
 *   idle to waiting and from waiting back to idle; when ready, it centres the map on the latest
 *   position at the current zoom, at once, through the tap's `centre`.
 * - **Access** (POS-2): without access a tap asks the platform with both precisions (design D8
 *   7); access allowed in that dialog goes on as a tap with access. When the platform answers
 *   with no access and remembers the refusal (it showed no dialog, or the user refused for good)
 *   the tap shows [LocationNoticeKind.REFUSED]; a refusal that the platform would ask about again
 *   shows nothing. A withdrawn access, found at a tap or at a return to the foreground, removes
 *   the dot without a notice. Nothing is asked at a launch or a return.
 * - **Notices** (POS-2, POS-3): with access, a tap while the device's location is switched off
 *   shows [LocationNoticeKind.SWITCHED_OFF]; otherwise a tap with approximate access shows
 *   [LocationNoticeKind.APPROXIMATE]. One notice at a time, a new one replacing the old; each
 *   stays [NOTICE_MS], by a timer on the app's clock, or, while a screen reader is on, until the
 *   user dismisses it or takes its action.
 *
 * The position goes nowhere but the screen (PRIVACY-2). Every member is called on the main thread.
 */
class LocationState(private val platform: Platform) : AppService {
    private val currentMode = mutableStateOf(LocationMode.IDLE)
    private val currentPosition = mutableStateOf<Position?>(null)
    private val currentFresh = mutableStateOf(false)
    private val currentNotice = mutableStateOf<LocationNotice?>(null)

    val mode: State<LocationMode> = currentMode

    /** The latest position taken from the platform's updates (POS-4); null before the first. */
    val position: State<Position?> = currentPosition

    /** Whether [position] is fresh (POS-4). */
    val fresh: State<Boolean> = currentFresh

    /** The location notice shown now (POS-2, POS-3), or null. */
    val notice: State<LocationNotice?> = currentNotice

    private var foreground = false
    private var mapShown = false
    private var closed = false
    private var updates: Cancellable? = null
    private var freshTimer: Cancellable? = null
    private var noticeTimer: Cancellable? = null
    private var notices = 0
    private var lastTakenMs: Long? = null

    /** The activity whose request for access waits for its answer. */
    private var asking: WeakReference<ComponentActivity>? = null

    /** Whether the app receives position updates now (POS-5). */
    val receiving: Boolean get() = updates != null

    /**
     * A tap of the location button (POS-1, POS-2): may ask for access through [activity]; when
     * the button is ready, [centre] is called at once with the position to centre the map on.
     */
    fun tap(activity: ComponentActivity, centre: (Position) -> Unit = {}) {
        if (closed) return
        val location = platform.location
        val access = location.access()
        if (access == Access.NONE) {
            // A withdrawn access found at the tap: the dot goes, without a notice.
            forgetPosition()
            follow()
            val waiting = asking?.get()
            if (waiting === activity && !activity.isDestroyed) return
            asking = WeakReference(activity)
            location.ask(activity) { answer ->
                if (asking?.get() === activity) asking = null
                if (closed) return@ask
                if (answer != Access.NONE) {
                    follow()
                    goOn(answer, centre)
                } else if (!location.wouldAsk(activity)) {
                    show(LocationNoticeKind.REFUSED)
                }
            }
            return
        }
        follow()
        goOn(access, centre)
    }

    /**
     * A launch (VIEW-5): the button starts idle (STATE-3), with no position, so no dot before the
     * first position taken from now on (POS-4, the website's decision 35), and no notice. Back ends
     * the activity but not the process, so this state lives on to the next launch. Called by the
     * map view at its first showing in an activity that the platform did not restore, before the
     * camera's launch; a return (VIEW-4) is no launch and keeps the state.
     */
    fun launch() {
        if (closed) return
        forgetPosition()
        dismissNotice()
    }

    /** The map screen is shown ([visible]) or no longer shown, for a page or the end of the activity (POS-5). */
    fun mapVisible(visible: Boolean) {
        if (closed || mapShown == visible) return
        mapShown = visible
        follow()
    }

    /** The user dismissed the notice (POS-3). */
    fun dismissNotice() {
        noticeTimer?.cancel()
        noticeTimer = null
        currentNotice.value = null
    }

    /** The user took the notice's `Settings` action (POS-2): the system settings open, and the notice goes. */
    fun noticeAction() {
        val shown = currentNotice.value ?: return
        dismissNotice()
        if (shown.kind.opensLocationSettings) platform.device.openLocationSettings() else platform.device.openAppSettings()
    }

    override fun onForeground() {
        if (closed) return
        foreground = true
        // An access withdrawn while the app was in the background removes the dot, silently (POS-2).
        if (platform.location.access() == Access.NONE) forgetPosition()
        follow()
    }

    override fun onBackground() {
        if (closed) return
        foreground = false
        follow()
        // The last position is old after the return until a new one arrives (POS-4).
        makeOld()
    }

    override fun close() {
        if (closed) return
        closed = true
        stopUpdates()
        freshTimer?.cancel()
        freshTimer = null
        noticeTimer?.cancel()
        noticeTimer = null
        asking = null
    }

    // --- Inside --------------------------------------------------------------------------------

    /** A tap with [access] goes on (POS-1, POS-2). */
    private fun goOn(access: Access, centre: (Position) -> Unit) {
        val switchedOn = platform.location.switchedOn()
        when (currentMode.value) {
            LocationMode.IDLE -> if (switchedOn) currentMode.value = LocationMode.WAITING
            LocationMode.WAITING -> currentMode.value = LocationMode.IDLE
            LocationMode.READY -> currentPosition.value?.let(centre)
        }
        when {
            !switchedOn -> show(LocationNoticeKind.SWITCHED_OFF)
            access == Access.APPROXIMATE -> show(LocationNoticeKind.APPROXIMATE)
        }
    }

    /** Starts or stops the updates as access, the foreground and the map screen allow (POS-5). */
    private fun follow() {
        val want = !closed && foreground && mapShown && platform.location.access() != Access.NONE
        android.util.Log.i("SunshineLoc", "app follow want=$want closed=$closed fg=$foreground map=$mapShown updates=${updates != null}")
        if (want && updates == null) {
            updates = platform.location.start { taken(it) }
            platform.hook?.positionsRequested(
                (platform.location as? AndroidLocation)?.requested ?: PositionRequest(emptyList(), true, MIN_INTERVAL_MS),
                platform.clock.nowMs()
            )
        } else if (!want && updates != null) {
            stopUpdates()
        }
    }

    private fun stopUpdates() {
        val running = updates ?: return
        updates = null
        running.cancel()
        platform.hook?.positionsStopped(platform.clock.nowMs())
    }

    /** A position from the platform: taken unless it comes sooner than a second after the last (POS-5). */
    private fun taken(p: Position) {
        android.util.Log.i("SunshineLoc", "app taken? closed=$closed updates=${updates != null} now=${platform.clock.nowMs()} last=$lastTakenMs")
        if (closed || updates == null) return
        val now = platform.clock.nowMs()
        val last = lastTakenMs
        if (last != null && now - last < MIN_INTERVAL_MS) return
        lastTakenMs = now
        platform.hook?.positionTaken(p.lat, p.lon, p.accuracyM, now)
        currentPosition.value = p
        currentFresh.value = true
        currentMode.value = LocationMode.READY
        freshTimer?.cancel()
        freshTimer = platform.clock.schedule(FRESH_MS, "location: position fresh") {
            freshTimer = null
            makeOld()
        }
    }

    /** The position gets old (POS-4): a ready button turns idle (POS-1). */
    private fun makeOld() {
        freshTimer?.cancel()
        freshTimer = null
        currentFresh.value = false
        if (currentMode.value == LocationMode.READY) currentMode.value = LocationMode.IDLE
    }

    /** No position any more: no dot, the button idle. */
    private fun forgetPosition() {
        freshTimer?.cancel()
        freshTimer = null
        currentPosition.value = null
        currentFresh.value = false
        currentMode.value = LocationMode.IDLE
    }

    private fun show(kind: LocationNoticeKind) {
        noticeTimer?.cancel()
        noticeTimer = null
        currentNotice.value = LocationNotice(kind, ++notices)
        // With a screen reader on, the notice stays until the user acts (POS-3).
        if (!platform.device.screenReaderOn()) {
            noticeTimer = platform.clock.schedule(NOTICE_MS, "location: notice") {
                noticeTimer = null
                currentNotice.value = null
            }
        }
    }

    companion object {
        /** How long a position is fresh: F of POS-4 (the website's decision 3). */
        const val FRESH_MS = 30_000L

        /** How long a location notice stays (POS-3: at least 8 s). */
        const val NOTICE_MS = 8_000L

        /** At most one position a second (POS-5). */
        const val MIN_INTERVAL_MS = 1_000L
    }
}
