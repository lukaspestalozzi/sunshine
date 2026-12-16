package sunshine.app.engine

import androidx.compose.runtime.State
import androidx.compose.runtime.mutableStateOf
import sunshine.app.data.AppService
import sunshine.app.data.ElevationStore
import sunshine.app.data.Settings
import sunshine.app.platform.Platform
import sunshine.core.Horizon
import sunshine.core.Periods
import sunshine.core.StepState
import sunshine.core.SunPosition

/**
 * Sunshine at the crosshair (INFO-2, INFO-6 to INFO-8, INFO-10, LIGHT-1, LIGHT-2): at rest, the
 * horizon through [Compute], restartable as tiles arrive, then the day's periods and the state at
 * the selected time; the stated horizon and sun of [Overrides]. Package 26 writes the body; until
 * then nothing is computed.
 */
class Point(
    private val platform: Platform,
    private val camera: CameraInput,
    private val selection: SelectionInput,
    private val settings: Settings,
    private val elevation: ElevationStore,
    private val compute: Compute,
    private val stats: Stats,
    private val overrides: Overrides
) : AppService {
    private val currentSun = mutableStateOf<SunPosition?>(null)
    private val currentState = mutableStateOf(StepState.NOT_COMPUTED)
    private val currentPeriods = mutableStateOf<Periods?>(null)
    private val currentSteps = mutableStateOf<List<StepState>>(emptyList())
    private val currentHorizon = mutableStateOf<Horizon?>(null)

    /** The sun at the crosshair at the selected instant, computed or stated (SKY-1, step 202); null before the first. */
    val sun: State<SunPosition?> = currentSun

    /** The state that the badge shows (INFO-7): `NOT_COMPUTED` while it loads. */
    val state: State<StepState> = currentState

    /** The day's sun periods (LIGHT-2, INFO-8); null while they load. */
    val periods: State<Periods?> = currentPeriods

    /** The state of each step of the selected day, in order (INFO-6); empty before the first. */
    val steps: State<List<StepState>> = currentSteps

    /** The crosshair's horizon (INFO-2, TERR-4); null while it loads or where there is none. */
    val horizon: State<Horizon?> = currentHorizon
}
