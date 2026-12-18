package sunshine.harness.stub

import android.content.Context
import android.content.ContextWrapper
import android.os.Build
import android.view.KeyEvent as AndroidKeyEvent
import android.window.OnBackInvokedCallback
import android.window.OnBackInvokedDispatcher
import androidx.activity.ComponentActivity
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.focusable
import androidx.compose.foundation.gestures.Orientation
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.gestures.draggable
import androidx.compose.foundation.gestures.rememberDraggableState
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.DatePicker
import androidx.compose.material3.DatePickerDialog
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.RadioButton
import androidx.compose.material3.Slider
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TimeInput
import androidx.compose.material3.TimePicker
import androidx.compose.material3.TimePickerDialog
import androidx.compose.material3.rememberDatePickerState
import androidx.compose.material3.rememberTimePickerState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.ExperimentalComposeUiApi
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.input.key.KeyEventType
import androidx.compose.ui.input.key.isShiftPressed
import androidx.compose.ui.input.key.key
import androidx.compose.ui.input.key.nativeKeyCode
import androidx.compose.ui.input.key.onKeyEvent
import androidx.compose.ui.input.key.onPreInterceptKeyBeforeSoftKeyboard
import androidx.compose.ui.input.key.type
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.CustomAccessibilityAction
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.customActions
import androidx.compose.ui.semantics.dismiss
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.dp
import java.time.LocalDate
import java.time.LocalTime
import java.time.ZoneOffset
import java.util.Locale
import kotlin.math.abs
import kotlin.math.roundToInt
import sunshine.app.testhook.TestIds
import sunshine.harness.run.JsonObject

/**
 * The stub's controls (package 10), for the self-test of steps 80 to 99 and 221: Material 3's
 * own components, as the app uses them, from the stage's list `controls`; each reports what the
 * user did to it into an element (`into`, `log`), so that step 102 reads it. An element of the
 * table with a control's id is left out: the control carries the id.
 *
 * - `{"kind": "field", "id", "into", "ime"?: "search"|"done", "focus"?: true, "preIme"?: true}`:
 *   a text field; appends `change:<text>` at each change, `ime:<action>` at its IME action, and,
 *   with `preIme`, takes the back key before the IME (`preime-back`);
 * - `{"kind": "keys", "id", "into", "actions"?: [labels]}`: a focusable element that appends
 *   `key:<KEYCODE>` (with `shift+`) for each key it gets, `focus:<id>` when it takes the focus,
 *   and `action:<label>` for each of its accessibility actions;
 * - `{"kind": "switch", "id", "label", "on"?, "into"}`: a row with a switch; appends `switch:on|off`;
 * - `{"kind": "slider", "id", "from", "to", "steps", "value", "unit", "into"}`: a slider and its
 *   value text `#<id>-value`; appends `slider:<value text>` when the user lets go;
 * - `{"kind": "choice", "id", "label", "options": [...], "value", "into"}`: a choice entry and its
 *   dialog (`#choice-dialog`, `#choice-option-<option>`); appends `choice:<label>=<option>`;
 * - `{"kind": "date", "initial": "YYYY-MM-DD", "into", "log"}`: the date dialog that the tap
 *   action `{"open": "date"}` opens (`#date-dialog`, `#date-dialog-ok`, `#date-dialog-cancel`);
 *   OK sets `into` to the date, a dismissal appends `date:dismissed` to `log`;
 * - `{"kind": "time", "initial": "HH:MM", "form"?: "dial"|"input", "into", "log"}`: the clock
 *   dialog that `{"open": "time"}` opens, likewise (`#time-dialog…`; the form toggle `Keyboard` or `Dial`);
 * - `{"kind": "scroller", "id", "items": [ids], "height", "lazy"?, "into"}`: a list of 48 dp rows
 *   in a scrolling area of that height in dp (`lazy`: a lazy list that carries the id itself,
 *   else a box with the id around a scrolling column); appends `offset:<pt>` as it scrolls;
 * - `{"kind": "notice", "id", "text", "into"}`: a notice that a swipe to the side (or the
 *   screen reader's dismiss action) removes; appends `notice:dismissed`;
 * - `{"kind": "drag", "id", "into"}`: an area that appends `drag:<dx>,<dy>` in pt for each drag;
 * - `{"kind": "back", "into", "finish"?: true, "overlay"?: true}`: the app's back handler, which
 *   appends `back` (and finishes the activity); `overlay`: a callback of the platform's overlay
 *   priority, which appends `overlay-back`.
 */
@OptIn(ExperimentalMaterial3Api::class, ExperimentalComposeUiApi::class, ExperimentalFoundationApi::class)
class StubControls(private val stub: StubApp, stage: JsonObject) {
    private val specs: List<JsonObject> = stage.objects("controls")

    private var dateOpen by mutableStateOf(false)
    private var timeOpen by mutableStateOf(false)
    private var choiceOpen by mutableStateOf<String?>(null)
    private val values = mutableStateMapOf<String, Any>()

    init {
        for (spec in specs) {
            val id = if (spec.has("id")) spec.string("id") else continue
            stub.elements[id] = StubApp.Element(absent = true)
            if (spec.string("kind") == "slider") stub.elements["$id-value"] = StubApp.Element(absent = true)
            if (spec.has("items")) for (item in spec.list("items")) stub.elements[item as String] = StubApp.Element(absent = true)
        }
        // The dialogs' ids are the controls' too.
        val dialogs = mapOf(
            "date" to listOf(TestIds.DATE_DIALOG, TestIds.DATE_DIALOG_OK, TestIds.DATE_DIALOG_CANCEL),
            "time" to listOf(TestIds.TIME_DIALOG, TestIds.TIME_DIALOG_OK, TestIds.TIME_DIALOG_CANCEL),
            "choice" to listOf(TestIds.CHOICE_DIALOG, TestIds.CHOICE_DIALOG_CANCEL)
        )
        for (spec in specs) for (id in dialogs[spec.string("kind")] ?: emptyList()) stub.elements[id] = StubApp.Element(absent = true)
    }

    /** Runs the tap action [a] when it is one of the controls'; false when it is not. */
    fun act(a: JsonObject): Boolean {
        if (!a.has("open")) return false
        when (val what = a.string("open")) {
            "date" -> dateOpen = true
            "time" -> timeOpen = true
            else -> throw IllegalArgumentException("the stub has no dialog $what")
        }
        return true
    }

    /** The controls, above the stub's table. */
    @Composable
    fun Content() {
        Column(Modifier.fillMaxWidth()) {
            for (spec in specs) Control(spec)
        }
    }

    @Composable
    private fun Control(spec: JsonObject) {
        when (val kind = spec.string("kind")) {
            "field" -> Field(spec)
            "keys" -> Keys(spec)
            "switch" -> SwitchRow(spec)
            "slider" -> SliderRow(spec)
            "choice" -> Choice(spec)
            "date" -> DateDialog(spec)
            "time" -> TimeDialog(spec)
            "scroller" -> Scroller(spec)
            "notice" -> Notice(spec)
            "drag" -> DragArea(spec)
            "back" -> Back(spec)
            else -> throw IllegalArgumentException("the stub has no control $kind")
        }
    }

    @Composable
    private fun Field(spec: JsonObject) {
        val id = spec.string("id")
        val into = spec.string("into")
        var text by remember { mutableStateOf("") }
        val focus = remember { FocusRequester() }
        val action = if (spec.has("ime")) spec.string("ime") else "done"
        var modifier = Modifier.testTag(id).fillMaxWidth().height(48.dp).focusRequester(focus)
        if (spec.has("preIme") && spec.boolean("preIme")) {
            modifier = modifier.onPreInterceptKeyBeforeSoftKeyboard {
                if (it.nativeKeyEvent.keyCode == AndroidKeyEvent.KEYCODE_BACK) {
                    if (it.type == KeyEventType.KeyDown) append(into, "preime-back")
                    true
                } else {
                    false
                }
            }
        }
        BasicTextField(
            value = text,
            onValueChange = {
                text = it
                append(into, "change:$it")
            },
            modifier = modifier,
            singleLine = true,
            keyboardOptions = KeyboardOptions(imeAction = if (action == "search") ImeAction.Search else ImeAction.Done),
            keyboardActions = KeyboardActions(onSearch = { append(into, "ime:search") }, onDone = { append(into, "ime:done") })
        )
        if (spec.has("focus") && spec.boolean("focus")) LaunchedEffect(Unit) { focus.requestFocus() }
    }

    @Composable
    private fun Keys(spec: JsonObject) {
        val id = spec.string("id")
        val into = spec.string("into")
        val labels = if (spec.has("actions")) spec.list("actions").map { it as String } else emptyList()
        Box(
            Modifier
                .testTag(id)
                .fillMaxWidth()
                .height(48.dp)
                .semantics {
                    customActions = labels.map { label ->
                        CustomAccessibilityAction(label) {
                            append(into, "action:$label")
                            true
                        }
                    }
                }.onFocusChanged { if (it.isFocused) append(into, "focus:$id") }
                .onKeyEvent {
                    if (it.type != KeyEventType.KeyDown) return@onKeyEvent false
                    val name = KEY_NAMES[it.key.nativeKeyCode] ?: "${it.key.nativeKeyCode}"
                    append(into, "key:${if (it.isShiftPressed) "shift+" else ""}$name")
                    name != "TAB"
                }.focusable()
        ) {
            Text(id, color = Color.Black)
        }
    }

    @Composable
    private fun SwitchRow(spec: JsonObject) {
        val id = spec.string("id")
        val on = values[id] as? Boolean ?: (spec.has("on") && spec.boolean("on"))
        Row(Modifier.testTag(id).fillMaxWidth().height(48.dp)) {
            Text(spec.string("label"), color = Color.Black)
            Switch(on, {
                values[id] = it
                append(spec.string("into"), "switch:${if (it) "on" else "off"}")
            })
        }
    }

    @Composable
    private fun SliderRow(spec: JsonObject) {
        val id = spec.string("id")
        val from = spec.long("from").toFloat()
        val to = spec.long("to").toFloat()
        val value = values[id] as? Float ?: spec.long("value").toFloat()
        val text = "${value.roundToInt()}${spec.string("unit")}"
        Column(Modifier.fillMaxWidth()) {
            Slider(
                value = value,
                onValueChange = { values[id] = it },
                modifier = Modifier.testTag(id).fillMaxWidth(),
                onValueChangeFinished = {
                    append(spec.string("into"), "slider:${(values[id] as? Float ?: value).roundToInt()}${spec.string("unit")}")
                },
                steps = spec.int("steps"),
                valueRange = from..to
            )
            Text(text, Modifier.testTag("$id-value"), color = Color.Black)
        }
    }

    @Composable
    private fun Choice(spec: JsonObject) {
        val id = spec.string("id")
        val label = spec.string("label")
        val options = spec.list("options").map { it as String }
        val value = values[id] as? String ?: spec.string("value")
        Row(
            Modifier
                .testTag(id)
                .fillMaxWidth()
                .height(48.dp)
                .selectable(selected = false, onClick = { choiceOpen = id }, role = Role.Button)
        ) {
            Text(label, color = Color.Black)
            Text(" $value", color = Color.Black)
        }
        if (choiceOpen == id) {
            AlertDialog(
                onDismissRequest = { choiceOpen = null },
                confirmButton = {},
                modifier = Modifier.testTag(TestIds.CHOICE_DIALOG),
                dismissButton = { TextButton({ choiceOpen = null }, Modifier.testTag(TestIds.CHOICE_DIALOG_CANCEL)) { Text("Cancel") } },
                title = { Text(label) },
                text = {
                    Column {
                        for (option in options) {
                            Row(
                                Modifier
                                    .testTag(TestIds.choiceOption(option))
                                    .fillMaxWidth()
                                    .height(48.dp)
                                    .selectable(selected = option == value, onClick = {
                                        values[id] = option
                                        choiceOpen = null
                                        append(spec.string("into"), "choice:$label=$option")
                                    }, role = Role.RadioButton)
                            ) {
                                RadioButton(selected = option == value, onClick = null)
                                Text(option)
                            }
                        }
                    }
                }
            )
        }
    }

    @Composable
    private fun DateDialog(spec: JsonObject) {
        if (!dateOpen) return
        val initial = LocalDate.parse(spec.string("initial")).atStartOfDay().toInstant(ZoneOffset.UTC).toEpochMilli()
        val state = rememberDatePickerState(initialSelectedDateMillis = initial, yearRange = 2000..2100)
        val close = { why: String ->
            dateOpen = false
            append(spec.string("log"), "date:$why")
        }
        DatePickerDialog(
            onDismissRequest = { close("dismissed") },
            confirmButton = {
                TextButton({
                    val picked = state.selectedDateMillis?.let { java.time.Instant.ofEpochMilli(it).atZone(ZoneOffset.UTC).toLocalDate() }
                    set(spec.string("into"), picked?.toString() ?: "none")
                    dateOpen = false
                }, Modifier.testTag(TestIds.DATE_DIALOG_OK)) { Text("OK") }
            },
            modifier = Modifier.testTag(TestIds.DATE_DIALOG),
            dismissButton = { TextButton({ close("cancel") }, Modifier.testTag(TestIds.DATE_DIALOG_CANCEL)) { Text("Cancel") } }
        ) {
            DatePicker(state)
        }
    }

    @Composable
    private fun TimeDialog(spec: JsonObject) {
        if (!timeOpen) return
        val initial = LocalTime.parse(spec.string("initial"))
        val state = rememberTimePickerState(initial.hour, initial.minute, is24Hour = true)
        var dial by remember { mutableStateOf(!spec.has("form") || spec.string("form") == "dial") }
        TimePickerDialog(
            onDismissRequest = {
                timeOpen = false
                append(spec.string("log"), "time:dismissed")
            },
            confirmButton = {
                TextButton({
                    set(spec.string("into"), "%02d:%02d".format(Locale.ROOT, state.hour, state.minute))
                    timeOpen = false
                }, Modifier.testTag(TestIds.TIME_DIALOG_OK)) { Text("OK") }
            },
            title = { Text("Select time") },
            modifier = Modifier.testTag(TestIds.TIME_DIALOG),
            modeToggleButton = {
                TextButton({ dial = !dial }, Modifier.testTag("time-dialog-mode")) { Text(if (dial) "Keyboard" else "Dial") }
            },
            dismissButton = {
                TextButton({
                    timeOpen = false
                    append(spec.string("log"), "time:cancel")
                }, Modifier.testTag(TestIds.TIME_DIALOG_CANCEL)) { Text("Cancel") }
            }
        ) {
            if (dial) TimePicker(state) else TimeInput(state)
        }
    }

    @Composable
    private fun Scroller(spec: JsonObject) {
        val id = spec.string("id")
        val items = spec.list("items").map { it as String }
        val height = spec.long("height").toInt().dp
        val into = spec.string("into")
        val density = LocalDensity.current.density
        if (spec.has("lazy") && spec.boolean("lazy")) {
            LazyColumn(Modifier.testTag(id).fillMaxWidth().height(height)) {
                items(items) { ItemRow(it) }
            }
        } else {
            val scroll = rememberScrollState()
            LaunchedEffect(scroll.value) { set(into, "offset:${(scroll.value / density).roundToInt()}") }
            Box(Modifier.testTag(id).fillMaxWidth().height(height)) {
                Column(Modifier.fillMaxWidth().verticalScroll(scroll)) {
                    for (item in items) ItemRow(item)
                }
            }
        }
    }

    @Composable
    private fun ItemRow(id: String) {
        Box(Modifier.testTag(id).fillMaxWidth().height(48.dp)) { Text(id, color = Color.Black) }
    }

    @Composable
    private fun Notice(spec: JsonObject) {
        val id = spec.string("id")
        if (values[id] == "dismissed") return
        val into = spec.string("into")
        var offset by remember { mutableFloatStateOf(0f) }
        var width by remember { mutableFloatStateOf(1f) }
        val gone = {
            values[id] = "dismissed"
            append(into, "notice:dismissed")
        }
        Box(
            Modifier
                .testTag(id)
                .fillMaxWidth()
                .height(48.dp)
                .offset { IntOffset(offset.roundToInt(), 0) }
                .onSizeChanged { width = it.width.toFloat() }
                .semantics {
                    dismiss {
                        gone()
                        true
                    }
                }.draggable(
                    rememberDraggableState { offset += it },
                    Orientation.Horizontal,
                    onDragStopped = { if (abs(offset) > width / 3) gone() else offset = 0f }
                )
        ) {
            Text(spec.string("text"), color = Color.Black)
        }
    }

    @Composable
    private fun DragArea(spec: JsonObject) {
        val id = spec.string("id")
        val into = spec.string("into")
        val density = LocalDensity.current.density
        Box(
            Modifier
                .testTag(id)
                .fillMaxWidth()
                .height(120.dp)
                .pointerInput(Unit) {
                    awaitEachGesture {
                        val down = awaitFirstDown()
                        var last = down.position
                        down.consume()
                        while (true) {
                            val event = awaitPointerEvent()
                            val change = event.changes.firstOrNull { it.id == down.id } ?: break
                            last = change.position
                            // The stub's own scrolling column does not take the drag.
                            change.consume()
                            if (!change.pressed) break
                        }
                        val d = last - down.position
                        append(into, "drag:${(d.x / density).roundToInt()},${(d.y / density).roundToInt()}")
                    }
                }
        ) {
            Text(id, color = Color.Black)
        }
    }

    @Composable
    private fun Back(spec: JsonObject) {
        val into = spec.string("into")
        val activity = LocalContext.current.activity()
        BackHandler {
            append(into, "back")
            if (spec.has("finish") && spec.boolean("finish")) activity?.finish()
        }
        if (spec.has("overlay") && spec.boolean("overlay") && activity != null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            DisposableEffect(activity) {
                val callback = OnBackInvokedCallback { append(into, "overlay-back") }
                activity.onBackInvokedDispatcher.registerOnBackInvokedCallback(OnBackInvokedDispatcher.PRIORITY_OVERLAY, callback)
                onDispose { activity.onBackInvokedDispatcher.unregisterOnBackInvokedCallback(callback) }
            }
        }
    }

    private fun Context.activity(): ComponentActivity? {
        var c: Context? = this
        while (c != null) {
            if (c is ComponentActivity) return c
            c = (c as? ContextWrapper)?.baseContext
        }
        return null
    }

    private fun append(id: String, word: String) {
        val e = stub.elements[id] ?: StubApp.Element()
        stub.elements[id] = e.copy(text = if (e.text.isEmpty()) word else "${e.text} $word")
    }

    private fun set(id: String, text: String) {
        stub.elements[id] = (stub.elements[id] ?: StubApp.Element()).copy(text = text)
    }

    private companion object {
        /** The names of the keys of step 86, as `KeyEvent.keyCodeToString` gives them without `KEYCODE_`. */
        val KEY_NAMES = mapOf(
            AndroidKeyEvent.KEYCODE_TAB to "TAB",
            AndroidKeyEvent.KEYCODE_ENTER to "ENTER",
            AndroidKeyEvent.KEYCODE_SPACE to "SPACE",
            AndroidKeyEvent.KEYCODE_ESCAPE to "ESCAPE",
            AndroidKeyEvent.KEYCODE_DEL to "DEL",
            AndroidKeyEvent.KEYCODE_DPAD_LEFT to "DPAD_LEFT",
            AndroidKeyEvent.KEYCODE_DPAD_RIGHT to "DPAD_RIGHT",
            AndroidKeyEvent.KEYCODE_DPAD_UP to "DPAD_UP",
            AndroidKeyEvent.KEYCODE_DPAD_DOWN to "DPAD_DOWN",
            AndroidKeyEvent.KEYCODE_PLUS to "PLUS",
            AndroidKeyEvent.KEYCODE_EQUALS to "EQUALS",
            AndroidKeyEvent.KEYCODE_MINUS to "MINUS"
        )
    }
}
