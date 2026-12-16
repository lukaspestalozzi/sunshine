package sunshine.app.testhook

import androidx.compose.ui.semantics.SemanticsPropertyKey
import androidx.compose.ui.semantics.SemanticsPropertyReceiver

/**
 * The readable states of `openspec/STEPS.md` 10.3: what tests read and users do not see. Each is
 * one semantics property, named as the state, on the node that carries the element's test id
 * (`Modifier.semantics { sunLineStyle = SunshineValues.SOLID }` beside `testTag(TestIds.SUN_LINE)`).
 * The harness reads them from the semantics tree on the JVM and on the emulator (design D6.2);
 * no accessibility service reads them. The values are the words of 10.3, the same on every
 * platform. A unit test compares the names with the vocabulary.
 */
object SunshineSemantics {
    /** `#time-tape-strip`: one entry per step of the selected day, in order (INFO-6, CLOCK-4). */
    val Steps = SemanticsPropertyKey<List<TapeStep>>("steps")

    /** `#time-tape`: the exact time under the needle, an instant in ms since the epoch, with its seconds (INFO-5). */
    val NeedleTime = SemanticsPropertyKey<Long>("needle-time")

    /** `#time-tape`: the hour labels over the whole selected day, in order (INFO-5). */
    val HourLabels = SemanticsPropertyKey<List<String>>("hour-labels")

    /** `#sun-line`: `solid`, `dashed` or `dotted` (INFO-10). */
    val Style = SemanticsPropertyKey<String>("style")

    /** `#sun-line`: the direction in which the line points, in degrees from north, clockwise (INFO-10). */
    val Azimuth = SemanticsPropertyKey<Double>("azimuth")

    /** `#sun-line`: its length on the screen in pt, from the crosshair to its end (INFO-10). */
    val Length = SemanticsPropertyKey<Double>("length")

    /** `#sun-symbol`: `sun`, `empty`, `night`, `hatched` or `fog` (INFO-10). */
    val Fill = SemanticsPropertyKey<String>("fill")

    /** `#sun-state`: `sun`, `shade`, `night`, `unknown` or `not computed` (INFO-7). */
    val State = SemanticsPropertyKey<String>("state")

    /** `#position-dot`: `fresh` or `old` (POS-4). */
    val Age = SemanticsPropertyKey<String>("age")

    /** `#location-button` and every icon of the app's own surfaces: the name of the symbol shown (POS-1, LOOK-2). */
    val Symbol = SemanticsPropertyKey<String>("symbol")

    /** `#location-button`: `pulsing`, `dimmed` or `steady` (POS-1, LOOK-4). */
    val Icon = SemanticsPropertyKey<String>("icon")

    /** Every icon of the app's own surfaces: its symbol set, `Material Symbols Rounded` (LOOK-2). */
    val SymbolSet = SemanticsPropertyKey<String>("symbol-set")

    /** Every key, in the order of STEPS 10.3. */
    val all: List<SemanticsPropertyKey<*>> =
        listOf(Steps, NeedleTime, HourLabels, Style, Azimuth, Length, Fill, State, Age, Symbol, Icon, SymbolSet)
}

/** One step of the selected day on the tape: its start, an instant in ms, and its state's word (10.3). */
data class TapeStep(val startMs: Long, val state: String)

/** The words of STEPS 10.3, as the readable states hold them. */
object SunshineValues {
    const val SUN = "sun"
    const val SHADE = "shade"
    const val NIGHT = "night"
    const val UNKNOWN = "unknown"
    const val NOT_COMPUTED = "not computed"

    const val SOLID = "solid"
    const val DASHED = "dashed"
    const val DOTTED = "dotted"

    const val EMPTY = "empty"
    const val HATCHED = "hatched"
    const val FOG = "fog"

    const val FRESH = "fresh"
    const val OLD = "old"

    const val LOCATION_SEARCHING = "location_searching"
    const val MY_LOCATION = "my_location"
    const val PULSING = "pulsing"
    const val DIMMED = "dimmed"
    const val STEADY = "steady"

    const val MATERIAL_SYMBOLS_ROUNDED = "Material Symbols Rounded"
}

var SemanticsPropertyReceiver.tapeSteps by SunshineSemantics.Steps
var SemanticsPropertyReceiver.needleTime by SunshineSemantics.NeedleTime
var SemanticsPropertyReceiver.hourLabels by SunshineSemantics.HourLabels
var SemanticsPropertyReceiver.sunLineStyle by SunshineSemantics.Style
var SemanticsPropertyReceiver.sunLineAzimuth by SunshineSemantics.Azimuth
var SemanticsPropertyReceiver.sunLineLength by SunshineSemantics.Length
var SemanticsPropertyReceiver.symbolFill by SunshineSemantics.Fill
var SemanticsPropertyReceiver.sunState by SunshineSemantics.State
var SemanticsPropertyReceiver.positionAge by SunshineSemantics.Age
var SemanticsPropertyReceiver.symbol by SunshineSemantics.Symbol
var SemanticsPropertyReceiver.iconState by SunshineSemantics.Icon
var SemanticsPropertyReceiver.symbolSet by SunshineSemantics.SymbolSet
