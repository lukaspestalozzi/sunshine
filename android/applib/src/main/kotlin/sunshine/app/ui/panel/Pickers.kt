package sunshine.app.ui.panel

import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.DatePicker
import androidx.compose.material3.DatePickerDialog
import androidx.compose.material3.DatePickerState
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TimeInput
import androidx.compose.material3.TimePicker
import androidx.compose.material3.TimePickerDialog
import androidx.compose.material3.TimePickerState
import androidx.compose.material3.rememberDatePickerState
import androidx.compose.material3.rememberTimePickerState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.ExperimentalComposeUiApi
import androidx.compose.ui.Modifier
import androidx.compose.ui.layout.Layout
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.testTagsAsResourceId
import androidx.compose.ui.unit.dp
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneOffset
import sunshine.app.AppGraph
import sunshine.app.testhook.TestIds

// The date and clock dialogs (INFO-4, design D8 2): Material 3's pickers in Material's dialogs,
// with `OK` and `Cancel` (PRIN-7) and the titles of the website's decision 14, in English whatever
// the device's language. `OK` hands the picked date or wall-clock time to the selection; `Cancel`,
// a tap outside and back close the dialog and change nothing. The shell shows them in the
// platform's look (`NativeLook`).

/** The years that the date picker offers (INFO-4: at least 2000-01-01 to 2100-12-31). */
val PICKER_YEARS: IntRange = 2000..2100

/** The UTC midnight of [date]: how Material's date picker holds a date. */
fun pickerMillis(date: LocalDate): Long = date.atStartOfDay(ZoneOffset.UTC).toInstant().toEpochMilli()

/** The date that Material's date picker holds as [millis]. */
fun pickedDate(millis: Long): LocalDate = Instant.ofEpochMilli(millis).atZone(ZoneOffset.UTC).toLocalDate()

/** Where Material's date picker sets its title. */
private val TitlePadding = PaddingValues(start = 24.dp, end = 12.dp, top = 16.dp)

/**
 * The date dialog (INFO-4, design D8 2): Material 3's date picker in its calendar form, open at the
 * selected date, 2000-01-01 to 2100-12-31; `OK` sets the picked date and keeps the wall-clock time.
 */
@OptIn(ExperimentalComposeUiApi::class, ExperimentalMaterial3Api::class)
@Composable
fun DateDialog(graph: AppGraph, modifier: Modifier = Modifier) {
    val selected = graph.selection.day.value.date
    val state = rememberDatePickerState(initialSelectedDateMillis = pickerMillis(selected), yearRange = PICKER_YEARS)
    DatePickerDialog(
        onDismissRequest = { graph.router.closeDialog() },
        confirmButton = { DateDialogOk(graph, state) },
        modifier = modifier.semantics { testTagsAsResourceId = true }.testTag(TestIds.DATE_DIALOG),
        dismissButton = { DateDialogCancel(graph) }
    ) {
        DatePicker(state, title = { Text("Select date", Modifier.padding(TitlePadding)) })
    }
}

/** The date dialog's `OK`: the picked date with the selected wall-clock time (INFO-4, CLOCK-2). */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun DateDialogOk(graph: AppGraph, state: DatePickerState, modifier: Modifier = Modifier) {
    TextButton(
        onClick = {
            state.selectedDateMillis?.let { graph.selection.selectDate(pickedDate(it)) }
            graph.router.closeDialog()
        },
        modifier = modifier.testTag(TestIds.DATE_DIALOG_OK)
    ) { Text("OK") }
}

/** The date dialog's `Cancel`: changes nothing. */
@Composable
fun DateDialogCancel(graph: AppGraph, modifier: Modifier = Modifier) {
    TextButton(onClick = { graph.router.closeDialog() }, modifier = modifier.testTag(TestIds.DATE_DIALOG_CANCEL)) { Text("Cancel") }
}

/**
 * The clock dialog (INFO-4, design D8 2, ANDROID-3): Material 3's time picker as a 24-hour dial,
 * whatever the device's setting, open at the selected wall-clock time, with the keyboard form a
 * tap away; `OK` sets the wall-clock time on the selected date, and keeps the instant where the
 * time is unchanged.
 */
@OptIn(ExperimentalComposeUiApi::class, ExperimentalMaterial3Api::class)
@Composable
fun TimeDialog(graph: AppGraph, modifier: Modifier = Modifier) {
    val selected = Instant.ofEpochMilli(graph.selection.instant.value).atZone(graph.selection.day.value.zone)
    val state = rememberTimePickerState(initialHour = selected.hour, initialMinute = selected.minute, is24Hour = true)
    var dial by rememberSaveable { mutableStateOf(true) }
    // The three buttons are one slot of Material's dialog, whose own row of buttons does not wrap:
    // at large font scales `OK` was pushed out of the dialog (LOOK-5, ANDROID-3: every font scale).
    TimePickerDialog(
        onDismissRequest = { graph.router.closeDialog() },
        confirmButton = {},
        title = { Text("Select time") },
        modifier = modifier.semantics { testTagsAsResourceId = true }.testTag(TestIds.TIME_DIALOG),
        modeToggleButton = {
            DialogButtonRows(
                start = { TextButton(onClick = { dial = !dial }) { Text(if (dial) "Keyboard" else "Dial") } },
                dismiss = { TimeDialogCancel(graph) },
                confirm = { TimeDialogOk(graph, state) }
            )
        }
    ) {
        if (dial) TimePicker(state) else TimeInput(state)
    }
}

/**
 * A dialog's buttons that wrap (LOOK-5: every font scale): [start] at the start, [dismiss] and
 * [confirm] at the end, on one line where the three fit; else [start] on a line of its own above
 * the other two; else each on a line of its own, the last two at the end. `OK` stays last, at the
 * end, and is never pushed out of the dialog.
 */
@Composable
fun DialogButtonRows(
    start: @Composable () -> Unit,
    dismiss: @Composable () -> Unit,
    confirm: @Composable () -> Unit,
    modifier: Modifier = Modifier
) {
    val buttons: @Composable () -> Unit = {
        start()
        dismiss()
        confirm()
    }
    Layout(content = buttons, modifier = modifier.fillMaxWidth()) { measurables, constraints ->
        val gap = BUTTON_GAP.roundToPx()
        val placeables = measurables.map { it.measure(constraints.copy(minWidth = 0, minHeight = 0)) }
        val width = if (constraints.hasBoundedWidth) constraints.maxWidth else placeables.sumOf { it.width } + 2 * gap
        val lines = buttonLines(placeables.map { it.width }, width, gap)
        val heights = lines.map { line -> line.maxOf { placeables[it].height } }
        layout(width, heights.sum().coerceIn(constraints.minHeight, constraints.maxHeight)) {
            var y = 0
            for ((k, line) in lines.withIndex()) {
                // The end of the line holds the dismiss and confirm buttons; the start button keeps the start.
                var x = width
                for (i in line.reversed()) {
                    val p = placeables[i]
                    val left = if (i == 0) 0 else x - p.width
                    p.place(left, y + (heights[k] - p.height) / 2)
                    x = left - gap
                }
                y += heights[k]
            }
        }
    }
}

/**
 * The lines of [DialogButtonRows] for buttons [widths] wide (start, dismiss, confirm) in [width]
 * with [gap] between neighbours: each line the buttons' indices, in order.
 */
fun buttonLines(widths: List<Int>, width: Int, gap: Int): List<List<Int>> {
    val (s, d, c) = widths
    return when {
        s + gap + d + gap + c <= width -> listOf(listOf(0, 1, 2))
        d + gap + c <= width -> listOf(listOf(0), listOf(1, 2))
        else -> listOf(listOf(0), listOf(1), listOf(2))
    }
}

/** The room between two buttons of a dialog. */
private val BUTTON_GAP = 8.dp

/** The clock dialog's `OK`: the picked wall-clock time on the selected date (INFO-4, CLOCK-2). */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun TimeDialogOk(graph: AppGraph, state: TimePickerState, modifier: Modifier = Modifier) {
    TextButton(
        onClick = {
            graph.selection.selectTime(state.hour, state.minute)
            graph.router.closeDialog()
        },
        modifier = modifier.testTag(TestIds.TIME_DIALOG_OK)
    ) { Text("OK") }
}

/** The clock dialog's `Cancel`: changes nothing. */
@Composable
fun TimeDialogCancel(graph: AppGraph, modifier: Modifier = Modifier) {
    TextButton(onClick = { graph.router.closeDialog() }, modifier = modifier.testTag(TestIds.TIME_DIALOG_CANCEL)) { Text("Cancel") }
}
