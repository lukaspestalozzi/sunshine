package sunshine.app.state

import androidx.compose.runtime.State
import androidx.compose.runtime.mutableStateOf
import sunshine.app.data.AppService
import sunshine.app.data.Connectivity
import sunshine.app.data.Photon
import sunshine.app.data.PhotonResult
import sunshine.app.data.Places
import sunshine.app.data.Settings
import sunshine.app.platform.Cancellable
import sunshine.app.platform.Platform
import sunshine.core.LatLon
import sunshine.core.Place
import sunshine.core.RecentEntry
import sunshine.core.SEARCH_LIMIT
import sunshine.core.coordinatesPlace
import sunshine.core.distanceM
import sunshine.core.distanceText
import sunshine.core.normalizeQuery
import sunshine.core.parseCoords
import sunshine.core.placesOf
import sunshine.core.recentPlaceOf
import sunshine.core.recentTextOf
import sunshine.core.resultCamera
import sunshine.core.roundedBias

/**
 * The search (FIND-1 to FIND-8, NETW-7): typing with the pause of the website's decision 4 on the
 * app's clock, one request at a time, saved answers by their age, the notice line, coordinates, the
 * results and choosing one.
 *
 * - **A session** is one showing of the `Search` page ([open] to [leave]): it starts with an empty
 *   field (FIND-1; also at a return after the platform ended the app, VIEW-4), and leaving it stops
 *   its work. Distances, bias and order use the map centre at the time the page opened, which the
 *   router keeps with the page ([center], VIEW-3).
 * - **Each change** of the text, and each change between online and offline, cancels the work and
 *   the request of the previous one, so that at most one request runs, and handles the text again
 *   (FIND-2): an empty text shows the recent entries (FIND-8), online or offline; coordinates (FIND-6) show their one
 *   entry, without a request; any other text shows the matching saved places at once, and then,
 *   online and with 3 or more characters (of the text as NETW-7 sends it), after a pause of
 *   [PAUSE_MS] on the app's clock, a saved answer to the same text and bias younger than `Reuse
 *   searches for` (FIND-5), or else a new request to Photon (NETW-7). Offline, saved answers are not
 *   used. A failed request is not retried; the text is handled again when it changes or the device
 *   goes online.
 * - **The list** (FIND-4): the saved matches, nearest first; an answer's results replace them, in
 *   Photon's order. At most [SEARCH_LIMIT] entries. Every answer is saved with its places.
 * - **The notice line** (FIND-3): offline [OFFLINE] (for any text that is not empty, coordinates
 *   included), while a request runs [SEARCHING], after a failed one [UNAVAILABLE]. [NONE_FOUND]
 *   stands where the list is empty after an answer, or offline or after a failure when no saved
 *   place matches; not while a request runs, nor online below 3 characters (the website's
 *   decision 29).
 * - **Choosing** an entry (FIND-7) puts the camera on it at once and closes the page; the time and
 *   the overlay are not touched, and a pending move to the user's position is cancelled (the
 *   camera's `moveTo`).
 * - **Recent entries** (FIND-8): when the page closes, the chosen entry is recorded, or, left
 *   without a choice, the text in the field, trimmed and with its whitespace collapsed; never
 *   coordinates, nor an empty text ([Places.record] keeps them). While the text is empty (a text
 *   of spaces alone counts as empty, as for FIND-2), [recents] holds them; choosing a recent place
 *   acts as FIND-7, choosing a recent text puts it into the field as if typed ([chooseRecent]).
 *
 * Every member is called on the main thread.
 */
class SearchState(
    private val platform: Platform,
    private val photon: Photon,
    private val places: Places,
    private val settings: Settings,
    private val connectivity: Connectivity,
    private val router: Router,
    private val camera: CameraState
) : AppService {
    /** What the list shows for the current text. */
    private enum class Phase {
        /** An empty text: the recent entries. */
        NOTHING,

        /** Coordinates: their one entry. */
        COORDINATES,

        /** Online, below 3 characters: the saved matches, no request. */
        SAVED,

        /** Online: the saved matches during the pause and the look-up of a saved answer. */
        PAUSE,

        /** Online: the saved matches while the request runs. */
        SEARCHING,

        /** An answer, received or saved: its results. */
        ANSWER,

        /** The request failed: the saved matches. */
        FAILED,

        /** Offline: the saved matches. */
        OFFLINE
    }

    private val currentText = mutableStateOf("")
    private val currentResults = mutableStateOf<List<Place>>(emptyList())
    private val currentNotice = mutableStateOf<String?>(null)
    private val currentNoneFound = mutableStateOf(false)
    private val currentRecents = mutableStateOf<List<RecentEntry>>(emptyList())

    /** The search field's text (FIND-1). */
    val text: State<String> = currentText

    /** The entries of the list, in order (FIND-4). */
    val results: State<List<Place>> = currentResults

    /** The notice line's text (FIND-3), or null where it is not shown. */
    val notice: State<String?> = currentNotice

    /** Whether `No places found` stands where the list is empty (FIND-3). */
    val noneFound: State<Boolean> = currentNoneFound

    /** The recent entries that the list shows, the most recent first: those of [Places] while the text is empty, else none (FIND-8). */
    val recents: State<List<RecentEntry>> = currentRecents

    private var session: Any? = null

    /** Whether an entry was chosen in this session: then leaving the page records no text (FIND-8). */
    private var chosen = false
    private var phase = Phase.NOTHING

    /** Counts the handlings of the text: an answer to an earlier one is dropped. */
    private var handling = 0

    private var matched: List<Place>? = null
    private var pause: Cancellable? = null
    private var matching: Cancellable? = null
    private var lookup: Cancellable? = null
    private var request: Cancellable? = null
    private var closed = false

    private val subscriptions: List<Cancellable> =
        listOf(
            connectivity.listen { if (session != null && currentText.value.isNotEmpty()) handle() },
            places.listen { placesChanged() }
        )

    /** The map centre at the time the page opened (FIND-1, VIEW-3): distances, bias and order. */
    val center: LatLon get() = router.area.value?.center ?: camera.camera.value.center

    /** The distance of [place] from [center] as the list writes it (FIND-4). */
    fun distance(place: Place): String = distanceText(distanceM(center, place.position))

    /**
     * The `Search` page is shown: a new session with an empty field (FIND-1, VIEW-4). Returns the
     * session, which [leave] names.
     */
    fun open(): Any {
        cancelWork()
        val opened = Any()
        session = opened
        chosen = false
        currentText.value = ""
        handle()
        return opened
    }

    /**
     * The page of [opened] is no longer shown: left without a choice, its text is recorded as a
     * recent entry (FIND-8); its work stops and its field empties.
     */
    fun leave(opened: Any) {
        if (session !== opened) return
        if (!chosen && !closed) recentTextOf(currentText.value)?.let { places.record(it) }
        session = null
        cancelWork()
        currentText.value = ""
        show(Phase.NOTHING, emptyList())
    }

    /** The user typed: the field now holds [text] (FIND-2). */
    fun type(text: String) {
        if (closed || text == currentText.value) return
        currentText.value = text
        handle()
    }

    /** The clear button (FIND-1): the field empties. */
    fun clear() = type("")

    /** The user chose [place] (FIND-7): the map is centred on it at once, and the page closes. */
    fun choose(place: Place) {
        if (closed) return
        val area = router.area.value
        val width = area?.widthPt?.takeIf { it > 0.0 } ?: camera.viewWidthPt
        val height = area?.heightPt?.takeIf { it > 0.0 } ?: camera.viewHeightPt
        cancelWork()
        chosen = true
        recentPlaceOf(place)?.let { places.record(it) }
        camera.moveTo(resultCamera(place, camera.camera.value, width, height))
        router.open(Page.MAP)
    }

    /** The user chose the recent [entry] (FIND-8): a place as [choose], a text into the field as if typed. */
    fun chooseRecent(entry: RecentEntry) {
        when (entry) {
            is RecentEntry.Chosen -> choose(entry.place)
            is RecentEntry.Typed -> type(entry.text)
        }
    }

    override fun close() {
        closed = true
        cancelWork()
        subscriptions.forEach { it.cancel() }
    }

    // --- Handling the text --------------------------------------------------------------------

    private fun handle() {
        if (closed) return
        cancelWork()
        val turn = ++handling
        val typed = currentText.value
        val query = normalizeQuery(typed)
        val online = connectivity.online.value
        if (query.isEmpty()) {
            show(Phase.NOTHING, emptyList())
            return
        }
        val coordinates = parseCoords(typed)
        if (coordinates != null) {
            show(Phase.COORDINATES, listOf(coordinatesPlace(coordinates)), offline = !online)
            return
        }
        val long = query.codePointCount(0, query.length) >= MIN_REQUEST_CHARS
        phase = when {
            !online -> Phase.OFFLINE
            long -> Phase.PAUSE
            else -> Phase.SAVED
        }
        matched = null
        // The list stays as it was until the saved matches are known, a moment later.
        currentNoneFound.value = false
        currentNotice.value = noticeOf(phase)
        match(turn)
        if (online && long) {
            pause = platform.clock.schedule(PAUSE_MS, "search: pause after typing") {
                pause = null
                if (turn == handling) afterPause(turn, query)
            }
        }
    }

    /** The saved places that match the text, at once (FIND-2). */
    private fun match(turn: Int) {
        matching?.cancel()
        matching = places.matches(currentText.value, center) { found ->
            matching = null
            if (turn != handling) return@matches
            matched = found
            if (phase != Phase.ANSWER) show(phase, found)
        }
    }

    /** The pause has passed: a saved answer that may be reused, or a request (FIND-2, FIND-5, NETW-7). */
    private fun afterPause(turn: Int, query: String) {
        val bias = roundedBias(center)
        lookup = places.answer(query, bias) { saved ->
            lookup = null
            if (turn != handling) return@answer
            val reuseMs = settings.values.value.reuseSearches.hours * HOUR_MS
            if (saved != null && platform.clock.nowMs() - saved.receivedMs < reuseMs) {
                showAnswer(saved.places)
            } else {
                send(turn, query, bias)
            }
        }
    }

    private fun send(turn: Int, query: String, bias: LatLon) {
        show(Phase.SEARCHING, matched ?: currentResults.value)
        request = photon.search(query, bias) { result ->
            request = null
            if (turn != handling) return@search
            when (result) {
                is PhotonResult.Found -> {
                    showAnswer(placesOf(result.features, center).take(SEARCH_LIMIT))
                    places.save(query, bias, result.features, result.body, platform.clock.nowMs())
                }

                is PhotonResult.Failed -> show(Phase.FAILED, matched ?: currentResults.value)
            }
        }
    }

    private fun showAnswer(found: List<Place>) {
        matching?.cancel()
        matching = null
        show(Phase.ANSWER, found)
    }

    /** The saved places changed (read at the start, saved, cleared): the saved matches shown are found again. */
    private fun placesChanged() {
        if (session == null || closed) return
        if (phase == Phase.NOTHING) currentRecents.value = places.recents
        when (phase) {
            Phase.SAVED, Phase.PAUSE, Phase.SEARCHING, Phase.FAILED, Phase.OFFLINE -> match(handling)
            Phase.NOTHING, Phase.COORDINATES, Phase.ANSWER -> {}
        }
    }

    // --- What is shown ------------------------------------------------------------------------

    private fun show(next: Phase, list: List<Place>, offline: Boolean = false) {
        phase = next
        currentResults.value = list.take(SEARCH_LIMIT)
        currentRecents.value = if (next == Phase.NOTHING && session != null) places.recents else emptyList()
        currentNotice.value = if (next == Phase.COORDINATES) (if (offline) OFFLINE else null) else noticeOf(next)
        currentNoneFound.value =
            when (next) {
                Phase.ANSWER -> list.isEmpty()
                Phase.OFFLINE, Phase.FAILED -> matched != null && list.isEmpty()
                else -> false
            }
    }

    private fun noticeOf(p: Phase): String? = when (p) {
        Phase.OFFLINE -> OFFLINE
        Phase.SEARCHING -> SEARCHING
        Phase.FAILED -> UNAVAILABLE
        else -> null
    }

    private fun cancelWork() {
        pause?.cancel()
        pause = null
        matching?.cancel()
        matching = null
        lookup?.cancel()
        lookup = null
        request?.cancel()
        request = null
    }

    companion object {
        /** The pause after the last change before a request (FIND-2: 250 ms to 1 s; the website's decision 4). */
        const val PAUSE_MS = 300L

        /** A text of fewer characters, as NETW-7 sends it, asks Photon nothing (FIND-2). */
        const val MIN_REQUEST_CHARS = 3

        /** The texts of the notice line and of the empty list (FIND-3). */
        const val OFFLINE = "Offline · showing saved places"
        const val SEARCHING = "Searching…"
        const val UNAVAILABLE = "Search unavailable · showing saved places"
        const val NONE_FOUND = "No places found"

        /** The field's placeholder (FIND-1). */
        const val PLACEHOLDER = "Search places or coordinates"

        private const val HOUR_MS = 3_600_000L
    }
}
