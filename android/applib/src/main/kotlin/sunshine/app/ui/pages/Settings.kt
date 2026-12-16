package sunshine.app.ui.pages

import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Slider
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.ExperimentalComposeUiApi
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.testTagsAsResourceId
import androidx.compose.ui.unit.dp
import sunshine.app.AppGraph
import sunshine.app.data.SettingsFormat
import sunshine.app.data.ShadeResolution
import sunshine.app.state.Choice
import sunshine.app.state.Dialog
import sunshine.app.state.Page
import sunshine.app.testhook.TestIds

/**
 * The `Settings` page (CFG-1): its entries in order, each with its current value; a choice opens a
 * single-choice dialog. Package 22 writes the entries' effects; 31 the offline and storage entries.
 */
@Composable
fun SettingsPage(graph: AppGraph, modifier: Modifier = Modifier) {
    val values = graph.settings.values.value
    PageFrame(
        modifier.testTag(TestIds.SETTINGS_PAGE),
        back = { SettingsBack(graph) },
        title = { SettingsTitle() }
    ) {
        OfflineMapsEntry(graph)
        SettingsSectionDisplay()
        CoordinatesSetting(graph)
        KeepScreenOnSetting(graph)
        SettingsSectionMap()
        StartAtSetting(graph)
        StartAtNote(graph)
        OverlayOpacitySetting(graph)
        SettingsSectionCalculation()
        ShadeResolutionSetting(graph)
        if (values.shadeResolution == ShadeResolution.CUSTOM) CustomResolutionSetting(graph)
        SettingsSectionStorage()
        BrowsedLimitSetting(graph)
        ClearBrowsedButton(graph)
        ClearBrowsedMessage(graph)
        ReuseSearchesSetting(graph)
        ClearSavedButton(graph)
        ClearSavedMessage(graph)
        SettingsSectionDebug()
        DebugSwitchTimings(graph)
        DebugSwitchTiles(graph)
        DebugSwitchDayState(graph)
        DebugSwitchAgreement(graph)
        SettingsSectionAbout()
        AboutSection(graph)
    }
}

/** The page's back arrow (VIEW-2). */
@Composable
fun SettingsBack(graph: AppGraph, modifier: Modifier = Modifier) {
    BackArrow(modifier.testTag(TestIds.SETTINGS_BACK)) { graph.router.back() }
}

/** The page's title `Settings`. */
@Composable
fun SettingsTitle(modifier: Modifier = Modifier) {
    Text("Settings", modifier.testTag(TestIds.SETTINGS_TITLE).semantics { heading() })
}

@Composable
private fun SectionHeading(text: String, modifier: Modifier) {
    Text(text, modifier.padding(top = 16.dp).semantics { heading() })
}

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

/** `Coordinates` (CFG-1, CFG-2). */
@Composable
fun CoordinatesSetting(graph: AppGraph, modifier: Modifier = Modifier) {
    val value = SettingsFormat.text(graph.settings.values.value.coordinates)
    Entry("Coordinates", value, modifier.testTag(TestIds.SETTING_COORDINATES)) {
        graph.router.openDialog(Dialog.ChoiceOf(Choice.COORDINATES))
    }
}

/** The switch `Keep screen on` (CFG-2). */
@Composable
fun KeepScreenOnSetting(graph: AppGraph, modifier: Modifier = Modifier) {
    SwitchEntry("Keep screen on", graph.settings.values.value.keepScreenOn, modifier.testTag(TestIds.SETTING_KEEP_SCREEN_ON))
}

/** `Start at` (VIEW-9). */
@Composable
fun StartAtSetting(graph: AppGraph, modifier: Modifier = Modifier) {
    val value = SettingsFormat.text(graph.settings.values.value.startAt)
    Entry("Start at", value, modifier.testTag(TestIds.SETTING_START_AT)) { graph.router.openDialog(Dialog.ChoiceOf(Choice.START_AT)) }
}

/** The note under `Start at` while location access is missing (POS-2); package 22 shows it only then. */
@Composable
fun StartAtNote(graph: AppGraph, modifier: Modifier = Modifier) {
    Text("…", modifier.testTag(TestIds.SETTING_START_AT_NOTE))
}

/** The slider `Overlay opacity` (CFG-1, OVL-5), with its value. */
@Composable
fun OverlayOpacitySetting(graph: AppGraph, modifier: Modifier = Modifier) {
    val percent = graph.settings.values.value.overlayOpacityPercent
    Column(modifier.fillMaxWidth()) {
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
            Text("Overlay opacity", Modifier.weight(1f))
            OverlayOpacityValue(graph)
        }
        Slider(
            value = percent.toFloat(),
            onValueChange = {},
            valueRange = 20f..90f,
            steps = 6,
            modifier = Modifier.testTag(TestIds.SETTING_OVERLAY_OPACITY).semantics { contentDescription = "Overlay opacity" }
        )
    }
}

/** The opacity slider's value. */
@Composable
fun OverlayOpacityValue(graph: AppGraph, modifier: Modifier = Modifier) {
    Text(SettingsFormat.percent(graph.settings.values.value.overlayOpacityPercent), modifier.testTag(TestIds.SETTING_OVERLAY_OPACITY_VALUE))
}

/** `Shade resolution` (OVL-9). */
@Composable
fun ShadeResolutionSetting(graph: AppGraph, modifier: Modifier = Modifier) {
    val value = SettingsFormat.text(graph.settings.values.value.shadeResolution)
    Entry("Shade resolution", value, modifier.testTag(TestIds.SETTING_SHADE_RESOLUTION)) {
        graph.router.openDialog(Dialog.ChoiceOf(Choice.SHADE_RESOLUTION))
    }
}

/** `Custom resolution`, while `Custom` is selected: opens its page (CFG-1, OVL-9). */
@Composable
fun CustomResolutionSetting(graph: AppGraph, modifier: Modifier = Modifier) {
    Entry("Custom resolution", null, modifier.testTag(TestIds.SETTING_CUSTOM_RESOLUTION)) { graph.router.open(Page.CUSTOM_RESOLUTION) }
}

/** `Reuse searches for` (FIND-5). */
@Composable
fun ReuseSearchesSetting(graph: AppGraph, modifier: Modifier = Modifier) {
    val value = SettingsFormat.text(graph.settings.values.value.reuseSearches)
    Entry("Reuse searches for", value, modifier.testTag(TestIds.SETTING_REUSE_SEARCHES)) {
        graph.router.openDialog(Dialog.ChoiceOf(Choice.REUSE_SEARCHES))
    }
}

/** The button `Clear saved places` (CFG-2): removes them without asking. */
@Composable
fun ClearSavedButton(graph: AppGraph, modifier: Modifier = Modifier) {
    Entry("Clear saved places", null, modifier.testTag(TestIds.CLEAR_SAVED_BUTTON)) {}
}

/** The line of `Clear saved places`: its result (CFG-2). */
@Composable
fun ClearSavedMessage(graph: AppGraph, modifier: Modifier = Modifier) {
    Text("", modifier.testTag(TestIds.CLEAR_SAVED_MESSAGE))
}

/** The debug switch `Timings` (CFG-4). */
@Composable
fun DebugSwitchTimings(graph: AppGraph, modifier: Modifier = Modifier) {
    SwitchEntry("Timings", graph.settings.values.value.debug.timings, modifier.testTag(TestIds.DEBUG_SWITCH_TIMINGS))
}

/** The debug switch `Tiles` (CFG-4). */
@Composable
fun DebugSwitchTiles(graph: AppGraph, modifier: Modifier = Modifier) {
    SwitchEntry("Tiles", graph.settings.values.value.debug.tiles, modifier.testTag(TestIds.DEBUG_SWITCH_TILES))
}

/** The debug switch `Day state` (CFG-4). */
@Composable
fun DebugSwitchDayState(graph: AppGraph, modifier: Modifier = Modifier) {
    SwitchEntry("Day state", graph.settings.values.value.debug.dayState, modifier.testTag(TestIds.DEBUG_SWITCH_DAY_STATE))
}

/** The debug switch `Agreement check` (CFG-4). */
@Composable
fun DebugSwitchAgreement(graph: AppGraph, modifier: Modifier = Modifier) {
    SwitchEntry("Agreement check", graph.settings.values.value.debug.agreement, modifier.testTag(TestIds.DEBUG_SWITCH_AGREEMENT))
}

/** A switch with its label; the modifier carries the switch's test id. */
@Composable
private fun SwitchEntry(label: String, on: Boolean, modifier: Modifier) {
    Row(Modifier.fillMaxWidth().heightIn(min = 48.dp), verticalAlignment = Alignment.CenterVertically) {
        Text(label, Modifier.weight(1f))
        Switch(checked = on, onCheckedChange = {}, modifier = modifier.semantics { contentDescription = label })
    }
}

/**
 * The single-choice dialog of an entry (CFG-1): its options with the current one selected, and
 * `Cancel`, which changes nothing. Package 22 makes a choice take effect.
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
        title = { Text(choice.label) },
        text = {
            Column(Modifier.selectableGroup()) {
                for (option in options) ChoiceOption(graph, option, option == current)
            }
        },
        modifier = modifier.semantics { testTagsAsResourceId = true }.testTag(TestIds.CHOICE_DIALOG)
    )
}

/** One option of the choice dialog, `choice-option-<option>` (STEPS 10.1). */
@Composable
fun ChoiceOption(graph: AppGraph, option: String, selected: Boolean, modifier: Modifier = Modifier) {
    Row(
        modifier
            .fillMaxWidth()
            .heightIn(min = 48.dp)
            .testTag(TestIds.choiceOption(option))
            .selectable(selected = selected, role = Role.RadioButton) {},
        verticalAlignment = Alignment.CenterVertically
    ) {
        Text(option)
    }
}

/** The choice dialog's `Cancel`. */
@Composable
fun ChoiceDialogCancel(graph: AppGraph, modifier: Modifier = Modifier) {
    TextButton(onClick = { graph.router.closeDialog() }, modifier = modifier.testTag(TestIds.CHOICE_DIALOG_CANCEL)) { Text("Cancel") }
}
