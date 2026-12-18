package sunshine.app.engine

import androidx.compose.runtime.State
import sunshine.app.platform.Cancellable
import sunshine.core.Camera
import sunshine.core.Day
import sunshine.core.ViewArea

// What the engine reads of the state layer. The layers of design D3 put engine below state, so an
// engine service cannot name `CameraState` or `Selection`; they implement these interfaces, and
// `AppGraph` passes them to the engine's services by constructor.

/** The map's camera as the engine reads it; `state.CameraState` implements it (package 21). */
interface CameraInput {
    /** The camera now, following every frame of a move (VIEW-8). */
    val camera: State<Camera>

    /** Whether the camera is at rest (VIEW-8): the horizon, periods, strip and overlay start only then. */
    val atRest: State<Boolean>

    /** The map view now: the camera with the view's size in pt. */
    val area: State<ViewArea>

    /** Calls [listener] on the main thread after each change of [camera], [atRest] or [area]. */
    fun listen(listener: () -> Unit): Cancellable
}

/** The selected time as the engine reads it; `state.Selection` implements it (package 23). */
interface SelectionInput {
    /** The selected instant, in ms of the app's clock (INFO-4). */
    val instant: State<Long>

    /** The selected day, in the app's zone (CLOCK-1, CLOCK-3). */
    val day: State<Day>

    /** Calls [listener] on the main thread after each change of [instant] or [day]. */
    fun listen(listener: () -> Unit): Cancellable
}
