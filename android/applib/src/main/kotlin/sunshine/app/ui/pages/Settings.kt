package sunshine.app.ui.pages

import androidx.activity.ComponentActivity
import androidx.activity.compose.LocalActivity
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.MutableState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.ExperimentalComposeUiApi
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.semantics.testTagsAsResourceId
import androidx.compose.ui.unit.dp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LifecycleEventEffect
import sunshine.app.AppGraph
import sunshine.app.data.ReuseSearches
import sunshine.app.data.SettingsFormat
import sunshine.app.data.ShadeResolution
import sunshine.app.data.StartAt
import sunshine.app.platform.Access
import sunshine.app.state.Choice
import sunshine.app.state.Dialog
import sunshine.app.state.Page
import sunshine.app.testhook.TestIds
import sunshine.app.ui.look.ChoiceRow
import sunshine.app.ui.look.ListRow
import sunshine.app.ui.look.PageScaffold
import sunshine.app.ui.look.Palette
import sunshine.app.ui.look.SectionHeading
import sunshine.app.ui.look.SunSlider
import sunshine.app.ui.look.SwitchRow
import sunshine.app.ui.look.Symbol
import sunshine.app.ui.look.TextAction
import sunshine.app.ui.look.TypeScale
import sunshine.core.CoordFormat

/**
 * The `Settings` page (CFG-1): its entries in order, each with its current value, on the page
 * scaffold of the look (VIEW-1). A choice opens its single-choice dialog ([ChoiceDialog]); a switch
 * and a choice take effect at once, `Overlay opacity` when the slider is let go, `Custom resolution`
 * when its page is left (CFG-1). `Offline maps` and the browsed tiles' entries are package 31's.
 *
 * What the page holds for itself, in `remember` (lost when the page is left, and after the
 * platform ended the app: VIEW-4): the result of `Clear saved places` and the location access that
 * the note of `Start at` follows.
 */
@Composable
fun SettingsPage(graph: AppGraph, modifier: Modifier = Modifier) {
    val values = graph.settings.values.value
    val access = rememberLocationAccess(graph)
    val clearSaved = remember { mutableStateOf<Boolean?>(null) }
    PageScaffold(
        title = SETTINGS_TITLE,
        onBack = { graph.router.back() },
        modifier = modifier.testTag(TestIds.SETTINGS_PAGE),
        backModifier = Modifier.settingsBack(),
        titleModifier = Modifier.settingsTitle()
    ) {
        OfflineMapsEntry(graph)
        SettingsSectionDisplay()
        CoordinatesSetting(graph)
        KeepScreenOnSetting(graph)
        SettingsSectionMap()
        StartAtSetting(graph)
        StartAtNote(graph, accessMissing = access.value == Access.NONE)
        OverlayOpacitySetting(graph)
        SettingsSectionCalculation()
        ShadeResolutionSetting(graph)
        if (values.shadeResolution == ShadeResolution.CUSTOM) CustomResolutionSetting(graph)
        SettingsSectionStorage()
        BrowsedLimitSetting(graph)
        ClearBrowsedButton(graph)
        ClearBrowsedMessage(graph)
        ReuseSearchesSetting(graph)
        ClearSavedButton(graph, onResult = { clearSaved.value = it })
        ClearSavedMessage(graph, result = clearSaved.value)
        SettingsSectionDebug()
        DebugSwitchTimings(graph)
        DebugSwitchTiles(graph)
        DebugSwitchDayState(graph)
        DebugSwitchAgreement(graph)
        SettingsSectionAbout()
        AboutSection(graph)
    }
}

private const val SETTINGS_TITLE = "Settings"

/** The page's back arrow (VIEW-2): the scaffold's arrow, which goes up to the map as the platform's back does. */
fun Modifier.settingsBack(): Modifier = testTag(TestIds.SETTINGS_BACK)

/** The page's title `Settings`: the scaffold's title, a heading. */
fun Modifier.settingsTitle(): Modifier = testTag(TestIds.SETTINGS_TITLE)

/** The heading of the section `Display`. */
@Composable
fun SettingsSectionDisplay(modifier: Modifier = Modifier) {
    SectionHeading("Display", modifier.testTag(TestIds.SETTINGS_SECTION_DISPLAY))
}

/** The heading of the section `Map`. */
@Composable
fun SettingsSectionMap(modifier: Modifier = Modifier) {
    SectionHeading("Map", modifier.testTag(TestIds.SETTINGS_SECTION_MAP))
}

/** The heading of the section `Calculation`. */
@Composable
fun SettingsSectionCalculation(modifier: Modifier = Modifier) {
    SectionHeading("Calculation", modifier.testTag(TestIds.SETTINGS_SECTION_CALCULATION))
}

/** The heading of the section `Storage`. */
@Composable
fun SettingsSectionStorage(modifier: Modifier = Modifier) {
    SectionHeading("Storage", modifier.testTag(TestIds.SETTINGS_SECTION_STORAGE))
}

/** The heading of the section `Debug`. */
@Composable
fun SettingsSectionDebug(modifier: Modifier = Modifier) {
    SectionHeading("Debug", modifier.testTag(TestIds.SETTINGS_SECTION_DEBUG))
}

/** The heading of the section `About`. */
@Composable
fun SettingsSectionAbout(modifier: Modifier = Modifier) {
    SectionHeading("About", modifier.testTag(TestIds.SETTINGS_SECTION_ABOUT))
}

/** `Coordinates` (CFG-1, CFG-2): the format of every position shown. */
@Composable
fun CoordinatesSetting(graph: AppGraph, modifier: Modifier = Modifier) {
    ChoiceEntry(graph, Choice.COORDINATES, modifier.testTag(TestIds.SETTING_COORDINATES))
}

/** The switch `Keep screen on` (CFG-2): kept on while the map screen is in front (`KeepScreenOn`). */
@Composable
fun KeepScreenOnSetting(graph: AppGraph, modifier: Modifier = Modifier) {
    SwitchSetting(
        graph,
        SettingsFormat.LABEL_KEEP_SCREEN_ON,
        { it.keepScreenOn },
        { s, on -> s.copy(keepScreenOn = on) },
        modifier.testTag(TestIds.SETTING_KEEP_SCREEN_ON)
    )
}

/** `Start at` (VIEW-9): choosing `My location` asks for location access (POS-2, [FollowStartAt]). */
@Composable
fun StartAtSetting(graph: AppGraph, modifier: Modifier = Modifier) {
    ChoiceEntry(graph, Choice.START_AT, modifier.testTag(TestIds.SETTING_START_AT))
}

/** The text of the note under `Start at` (POS-2). */
const val START_AT_NOTE = "Location access is off: the map opens at the last view."

/**
 * The note under `Start at` (POS-2): shown while `My location` is selected and the app has no
 * location access, since the map then opens at the last view (VIEW-9). With another `Start at`
 * the access does not matter, and no note is shown (a reading: POS-2 names the note beside `My
 * location`). [accessMissing] is the access that the page follows ([rememberLocationAccess]).
 */
@Composable
fun StartAtNote(graph: AppGraph, modifier: Modifier = Modifier, accessMissing: Boolean = graph.platform.location.access() == Access.NONE) {
    if (graph.settings.values.value.startAt != StartAt.MY_LOCATION || !accessMissing) return
    Text(
        START_AT_NOTE,
        modifier.fillMaxWidth().testTag(TestIds.SETTING_START_AT_NOTE).padding(bottom = 4.dp),
        style = TypeScale.bodyMedium,
        color = Palette.Slate
    )
}

/**
 * The app's location access as the Settings page follows it (POS-2): read when the page opens and
 * at each return to it (the user may have changed it in the system settings), and from the
 * answer of the platform's dialog that choosing `My location` opens ([FollowStartAt]).
 */
@Composable
private fun rememberLocationAccess(graph: AppGraph): MutableState<Access> {
    val location = graph.platform.location
    val access = remember { mutableStateOf(location.access()) }
    LifecycleEventEffect(Lifecycle.Event.ON_RESUME) { access.value = location.access() }
    FollowStartAt(graph, access)
    return access
}

/**
 * POS-2: when the user chooses `Start at` `My location` (the value changes to it while the page is
 * shown) and the app has no location access, the app asks for it, with both precisions (design D8
 * 7); `My location` stays selected whatever the answer, and the answer updates [access]. A page
 * that opens with `My location` already stored asks nothing (never at launch).
 */
@Composable
private fun FollowStartAt(graph: AppGraph, access: MutableState<Access>) {
    val location = graph.platform.location
    val activity = LocalActivity.current as? ComponentActivity
    val startAt = graph.settings.values.value.startAt
    var before by remember { mutableStateOf(startAt) }
    LaunchedEffect(startAt) {
        val chosen = startAt == StartAt.MY_LOCATION && before != StartAt.MY_LOCATION
        before = startAt
        access.value = location.access()
        if (chosen && access.value == Access.NONE && activity != null) location.ask(activity) { access.value = it }
    }
}

/** The slider `Overlay opacity` (CFG-1, OVL-5), with its value: it takes effect when it is let go. */
@Composable
fun OverlayOpacitySetting(graph: AppGraph, modifier: Modifier = Modifier) {
    val stored = graph.settings.values.value.overlayOpacityPercent
    var dragged by remember { mutableStateOf<Int?>(null) }
    val shown = dragged ?: stored
    Column(modifier.fillMaxWidth().padding(vertical = 4.dp)) {
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
            Text(SettingsFormat.LABEL_OVERLAY_OPACITY, Modifier.weight(1f), style = TypeScale.bodyLarge)
            OverlayOpacityValue(graph, percent = shown)
        }
        SliderFrame {
            SunSlider(
                value = shown.toFloat(),
                onChange = { dragged = opacityStop(it) },
                range = OPACITY_RANGE,
                steps = SettingsFormat.OPACITIES.size - 2,
                onDone = {
                    val chosen = dragged
                    dragged = null
                    if (chosen != null) graph.settings.update { it.copy(overlayOpacityPercent = chosen) }
                },
                modifier = Modifier
                    .fillMaxWidth()
                    .testTag(TestIds.SETTING_OVERLAY_OPACITY)
                    .semantics {
                        contentDescription = SettingsFormat.LABEL_OVERLAY_OPACITY
                        stateDescription = SettingsFormat.percent(shown)
                    }
            )
        }
    }
}

private val OPACITY_RANGE = SettingsFormat.OPACITIES.first().toFloat()..SettingsFormat.OPACITIES.last().toFloat()

/** The stop of `Overlay opacity` nearest to a slider's value: 20 % to 90 % in steps of 10 % (CFG-1). */
fun opacityStop(value: Float): Int = SettingsFormat.OPACITIES.minBy { kotlin.math.abs(it - value) }

/** The opacity slider's value: `60 %`; [percent] is the slider's while it is dragged. */
@Composable
fun OverlayOpacityValue(graph: AppGraph, modifier: Modifier = Modifier, percent: Int = graph.settings.values.value.overlayOpacityPercent) {
    Text(SettingsFormat.percent(percent), modifier.testTag(TestIds.SETTING_OVERLAY_OPACITY_VALUE), style = TypeScale.bodyLarge)
}

/** `Shade resolution` (OVL-9): `Custom` adds the entry `Custom resolution`. */
@Composable
fun ShadeResolutionSetting(graph: AppGraph, modifier: Modifier = Modifier) {
    ChoiceEntry(graph, Choice.SHADE_RESOLUTION, modifier.testTag(TestIds.SETTING_SHADE_RESOLUTION))
}

/** The value of the entry `Custom resolution`: its cell and its step, `2 pt, 5 min`. */
fun customResolutionText(cellPt: Int, stepMinutes: Int): String = "${SettingsFormat.pt(cellPt)}, ${SettingsFormat.minutes(stepMinutes)}"

/** `Custom resolution`, while `Custom` is selected: its stored values; opens its page (CFG-1, OVL-9). */
@Composable
fun CustomResolutionSetting(graph: AppGraph, modifier: Modifier = Modifier) {
    val custom = graph.settings.values.value.customResolution
    ListRow(
        "Custom resolution",
        customResolutionText(custom.cellPt, custom.stepMinutes),
        modifier.testTag(TestIds.SETTING_CUSTOM_RESOLUTION),
        onClick = { graph.router.open(Page.CUSTOM_RESOLUTION) },
        trailing = Symbol.CHEVRON_RIGHT
    )
}

/** `Reuse searches for` (FIND-5). */
@Composable
fun ReuseSearchesSetting(graph: AppGraph, modifier: Modifier = Modifier) {
    ChoiceEntry(graph, Choice.REUSE_SEARCHES, modifier.testTag(TestIds.SETTING_REUSE_SEARCHES))
}

/** The texts of `Clear saved places`' result (CFG-2). */
const val CLEARED = "Saved places cleared"
const val NOT_CLEARED = "Saved places could not be cleared. Try again."

/**
 * The button `Clear saved places` (CFG-2): removes every saved place and answer at once, without
 * asking; [onResult] gets whether all are gone.
 */
@Composable
fun ClearSavedButton(graph: AppGraph, modifier: Modifier = Modifier, onResult: (Boolean) -> Unit = {}) {
    ListRow(
        "Clear saved places",
        null,
        modifier.testTag(TestIds.CLEAR_SAVED_BUTTON),
        onClick = { graph.places.clear(onResult) }
    )
}

/**
 * The line of `Clear saved places`: its last [result] (CFG-2), `Saved places cleared` or `Saved places
 * could not be cleared. Try again.`, a polite status message (LOOK-5); nothing before the first.
 */
@Composable
fun ClearSavedMessage(graph: AppGraph, modifier: Modifier = Modifier, result: Boolean? = null) {
    if (result == null) return
    Text(
        if (result) CLEARED else NOT_CLEARED,
        modifier.fillMaxWidth().testTag(TestIds.CLEAR_SAVED_MESSAGE).semantics { liveRegion = LiveRegionMode.Polite },
        style = TypeScale.bodyMedium
    )
}

/** The debug switch `Timings` (CFG-4): the debug box's durations. */
@Composable
fun DebugSwitchTimings(graph: AppGraph, modifier: Modifier = Modifier) {
    SwitchSetting(
        graph,
        SettingsFormat.LABEL_TIMINGS,
        { it.debug.timings },
        { s, on -> s.copy(debug = s.debug.copy(timings = on)) },
        modifier.testTag(TestIds.DEBUG_SWITCH_TIMINGS)
    )
}

/** The debug switch `Tiles` (CFG-4): the debug box's tile counts. */
@Composable
fun DebugSwitchTiles(graph: AppGraph, modifier: Modifier = Modifier) {
    SwitchSetting(
        graph,
        SettingsFormat.LABEL_TILES,
        { it.debug.tiles },
        { s, on -> s.copy(debug = s.debug.copy(tiles = on)) },
        modifier.testTag(TestIds.DEBUG_SWITCH_TILES)
    )
}

/** The debug switch `Day state` (CFG-4): the debug box's day. */
@Composable
fun DebugSwitchDayState(graph: AppGraph, modifier: Modifier = Modifier) {
    SwitchSetting(
        graph,
        SettingsFormat.LABEL_DAY_STATE,
        { it.debug.dayState },
        { s, on -> s.copy(debug = s.debug.copy(dayState = on)) },
        modifier.testTag(TestIds.DEBUG_SWITCH_DAY_STATE)
    )
}

/** The debug switch `Agreement check` (CFG-4): the agreement check runs while it is on. */
@Composable
fun DebugSwitchAgreement(graph: AppGraph, modifier: Modifier = Modifier) {
    SwitchSetting(
        graph,
        SettingsFormat.LABEL_AGREEMENT,
        { it.debug.agreement },
        { s, on -> s.copy(debug = s.debug.copy(agreement = on)) },
        modifier.testTag(TestIds.DEBUG_SWITCH_AGREEMENT)
    )
}

/** A setting that is on or off: one switch row, whose change is stored at once (CFG-1). The modifier carries its test id. */
@Composable
private fun SwitchSetting(
    graph: AppGraph,
    label: String,
    read: (sunshine.app.data.StoredSettings) -> Boolean,
    write: (sunshine.app.data.StoredSettings, Boolean) -> sunshine.app.data.StoredSettings,
    modifier: Modifier
) {
    val on = read(graph.settings.values.value)
    SwitchRow(label, on, { value -> graph.settings.update { write(it, value) } }, modifier)
}

/** An entry that opens the single-choice dialog of [choice] (CFG-1): its label and its current value. The modifier carries its test id. */
@Composable
private fun ChoiceEntry(graph: AppGraph, choice: Choice, modifier: Modifier) {
    val value = SettingsFormat.texts(graph.settings.values.value)[choice.label]
    ListRow(choice.label, value, modifier, onClick = { graph.router.openDialog(Dialog.ChoiceOf(choice)) })
}

/**
 * The single-choice dialog of an entry (CFG-1, design D8 3): titled with the entry's label, its
 * options in CFG-1's order with the current one marked, and `Cancel`, which changes nothing; back
 * and a tap outside close it as `Cancel` does. Choosing an option closes it and takes effect at
 * once ([choose]).
 */
@OptIn(ExperimentalComposeUiApi::class)
@Composable
fun ChoiceDialog(graph: AppGraph, choice: Choice, modifier: Modifier = Modifier) {
    val options = SettingsFormat.CHOICES.getValue(choice.label)
    val current = SettingsFormat.texts(graph.settings.values.value)[choice.label]
    AlertDialog(
        onDismissRequest = { graph.router.closeDialog() },
        confirmButton = {},
        dismissButton = { ChoiceDialogCancel(graph) },
        title = { Text(choice.label, Modifier.semantics { heading() }, style = TypeScale.titleLarge) },
        text = {
            Column(Modifier.fillMaxWidth().verticalScroll(rememberScrollState()).selectableGroup()) {
                for (option in options) ChoiceOption(graph, option, option == current, onSelect = { choose(graph, choice, option) })
            }
        },
        containerColor = Palette.Paper,
        titleContentColor = Palette.Ink,
        textContentColor = Palette.Ink,
        modifier = modifier.semantics { testTagsAsResourceId = true }.testTag(TestIds.CHOICE_DIALOG)
    )
}

/** One option of the choice dialog, `choice-option-<option>` (STEPS 10.1): a radio button and its text. */
@Composable
fun ChoiceOption(graph: AppGraph, option: String, selected: Boolean, modifier: Modifier = Modifier, onSelect: () -> Unit = {}) {
    ChoiceRow(option, selected, onSelect, modifier.testTag(TestIds.choiceOption(option)))
}

/** The choice dialog's `Cancel`: closes it and changes nothing (CFG-1). */
@Composable
fun ChoiceDialogCancel(graph: AppGraph, modifier: Modifier = Modifier) {
    TextAction("Cancel", { graph.router.closeDialog() }, modifier.testTag(TestIds.CHOICE_DIALOG_CANCEL))
}

/**
 * The user chose [option] in the dialog of [choice] (CFG-1): the dialog closes and the value takes
 * effect at once, stored in one write. A new `Browsed tiles limit` trims the browsed tiles to it at
 * once, off the main thread (REG-7). An option that the choice does not offer changes nothing.
 */
fun choose(graph: AppGraph, choice: Choice, option: String) {
    graph.router.closeDialog()
    val settings = graph.settings
    when (choice) {
        Choice.COORDINATES -> CoordFormat.entries.firstOrNull { SettingsFormat.text(it) == option }?.let { v ->
            settings.update { it.copy(coordinates = v) }
        }

        Choice.START_AT -> StartAt.entries.firstOrNull { SettingsFormat.text(it) == option }?.let { v ->
            settings.update { it.copy(startAt = v) }
        }

        Choice.SHADE_RESOLUTION -> ShadeResolution.entries.firstOrNull { SettingsFormat.text(it) == option }?.let { v ->
            settings.update { it.copy(shadeResolution = v) }
        }

        Choice.REUSE_SEARCHES -> ReuseSearches.entries.firstOrNull { SettingsFormat.text(it) == option }?.let { v ->
            settings.update { it.copy(reuseSearches = v) }
        }

        Choice.BROWSED_TILES_LIMIT -> SettingsFormat.BROWSED_LIMITS.firstOrNull { SettingsFormat.mib(it) == option }?.let { v ->
            settings.update { it.copy(browsedLimitMiB = v) }
            val bytes = v.toLong() * MIB
            graph.platform.tasks.io("tiles-trim", { graph.tiles.trim(bytes) }) {}
        }
    }
}

private const val MIB = 1024L * 1024L
