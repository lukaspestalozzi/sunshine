package sunshine.harness.stub

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.text.input.rememberTextFieldState
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.DatePicker
import androidx.compose.material3.DatePickerDialog
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.RadioButton
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TimePicker
import androidx.compose.material3.TimePickerDialog
import androidx.compose.material3.rememberDatePickerState
import androidx.compose.material3.rememberTimePickerState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalSoftwareKeyboardController
import androidx.compose.ui.platform.LocalWindowInfo
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.CustomAccessibilityAction
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.ProgressBarRangeInfo
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.customActions
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.hideFromAccessibility
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.progressBarRangeInfo
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.setProgress
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.LinkAnnotation
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.withLink
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import java.time.LocalDate
import java.time.ZoneOffset
import sunshine.app.platform.Platform
import sunshine.harness.run.JsonObject

/**
 * The stub's elements for the element and accessibility checks (package 11, steps 101 to 120,
 * 185 to 190): an element of a stage may say what kind of control it is and how it is announced,
 * and a tap may open a dialog or an address outside the app. Nothing here has behaviour of its
 * own beyond what a stage says.
 *
 * Keys of an element in a stage (beside `text`, `hidden`, `absent` and `states` of [StubApp]):
 * `kind` (`button`, `switch`, `segment`, `option`, `slider`, `link`, `heading`, `field`,
 * `group`, `plain`), `enabled`, `selected`, `on`, `description` (the content description),
 * `value` (the state description), `actions` (custom accessibility actions), `live` (`polite` or
 * `assertive`), `focused` and `keyboard` (a field that takes the focus and shows the keyboard at
 * its first frame), `lines` (texts, each a line of its own), `width`, `height` and `offset` (dp;
 * a negative offset draws the element over the one before it).
 *
 * A stage's `only` (a list of ids) leaves out every other element and shows the listed ones in its
 * order.
 *
 * Actions (in a stage's `launch` or `taps`): `{"open": address}`, `{"open-settings": "app" |
 * "location"}` through the platform's `DeviceState` as the app opens them; `{"dialog": "choice",
 * "title": t, "options": [..], "marked": o, "ids"?: [..]}`, `{"dialog": "date", "date":
 * "YYYY-MM-DD", "from"?: year, "to"?: year}`, `{"dialog": "time", "clock": "HH:MM", "is24"?:
 * true}` (Material 3's dialogs, as design D8 2 and 3 choose them) and `{"dialog": "none"}`;
 * `{"extra": id, …keys}` changes an element's keys.
 */
object StubElements {
    /** The keys that make an element one of this file's. */
    private val KEYS = setOf(
        "kind", "enabled", "selected", "on", "description", "value", "actions", "live", "focused", "keyboard", "lines", "width",
        "height", "offset"
    )

    private class State(val stub: StubApp) {
        val extras = mutableStateMapOf<String, Map<String, Any?>>()
        var dialog by mutableStateOf<JsonObject?>(null)
    }

    private var state: State? = null

    private fun of(stub: StubApp): State {
        val current = state
        if (current != null && current.stub === stub) return current
        val fresh = State(stub)
        stub.stage?.takeIf { it.has("elements") }?.obj("elements")?.let { e ->
            for (id in e.keys()) {
                val o = e.obj(id).toMap()
                if (o.keys.any { it in KEYS }) fresh.extras[id] = o
            }
        }
        state = fresh
        return fresh
    }

    /**
     * Whether the element [id] is left out because the stage's `only` lists the elements it shows
     * (a short screen for the checks of the whole screen, step 120).
     */
    fun left(stub: StubApp, id: String): Boolean {
        val only = stub.stage?.takeIf { it.has("only") }?.list("only") ?: return false
        return id !in only
    }

    /** Whether the element [id] is drawn by this file. */
    fun has(stub: StubApp, id: String): Boolean = of(stub).extras.containsKey(id)

    /** Whether a field of the stage shows the keyboard at its first frame (key `keyboard`). */
    fun showsKeyboard(stub: StubApp): Boolean = of(stub).extras.values.any { it["keyboard"] == true }

    /** Runs the action [a] when it is one of this file's; false when it is not. */
    fun act(stub: StubApp, a: JsonObject, p: Platform): Boolean {
        val s = of(stub)
        when {
            a.has("open") -> p.device.open(a.string("open"))

            a.has("open-settings") ->
                when (a.string("open-settings")) {
                    "app" -> p.device.openAppSettings()
                    "location" -> p.device.openLocationSettings()
                    else -> throw IllegalArgumentException("open-settings is `app` or `location`")
                }

            a.has("dialog") -> s.dialog = if (a.string("dialog") == "none") null else a

            a.has("extra") -> {
                val id = a.string("extra")
                s.extras[id] = (s.extras[id] ?: emptyMap()) + a.toMap().filterKeys { it != "extra" }
            }

            else -> return false
        }
        return true
    }

    /** The element [id], drawn as its keys say. */
    @Composable
    fun Element(stub: StubApp, id: String, e: StubApp.Element) {
        val x = of(stub).extras[id] ?: return
        val kind = x["kind"] as? String ?: "plain"
        val enabled = x["enabled"] as? Boolean ?: true
        // The offset comes first, so that the element's bounds, as its semantics report them, move with it.
        var m: Modifier = Modifier
            .then(if (x.containsKey("offset")) Modifier.offset(y = dp(x["offset"])) else Modifier)
            .testTag(id)
            .then(if (x.containsKey("width")) Modifier.width(dp(x["width"])) else Modifier.fillMaxWidth())
            .then(if (x.containsKey("height")) Modifier.height(dp(x["height"])) else Modifier)
            .background(if (x.containsKey("offset")) Color(0xFFDDDDDD) else Color.White)
            .alpha(if (e.hidden) 0f else 1f)
        m = when (kind) {
            "button" -> m.clickable(enabled = enabled, role = Role.Button) { stub.tapped(id) }
            "switch" -> m.toggleable(value = x["on"] == true, enabled = enabled, role = Role.Switch) { stub.tapped(id) }
            "segment" -> m.selectable(selected = x["selected"] == true, enabled = enabled, role = Role.Tab) { stub.tapped(id) }
            "option" -> m.selectable(selected = x["selected"] == true, enabled = enabled, role = Role.RadioButton) { stub.tapped(id) }
            "group" -> m.selectableGroup()
            else -> m
        }
        // A heading's text is announced with it, as a `Text` that carries `heading()` would be.
        m = m.semantics(mergeDescendants = kind == "heading") {
            if (e.hidden) hideFromAccessibility()
            (x["description"] as? String)?.let { contentDescription = it }
            (x["value"] as? String)?.let { stateDescription = it }
            if (kind == "heading") heading()
            if (kind == "slider") {
                progressBarRangeInfo = ProgressBarRangeInfo(0.5f, 0f..1f)
                setProgress { true }
            }
            (x["actions"] as? List<*>)?.let { labels -> customActions = labels.map { CustomAccessibilityAction(it as String) { true } } }
            when (x["live"]) {
                "polite" -> liveRegion = LiveRegionMode.Polite
                "assertive" -> liveRegion = LiveRegionMode.Assertive
            }
        }
        when (kind) {
            "field" -> Field(m, e.text, x["focused"] == true, x["keyboard"] == true)

            "link" ->
                Box(m) {
                    Text(
                        buildAnnotatedString {
                            withLink(LinkAnnotation.Url("https://example.org/")) { append(e.text) }
                        },
                        color = Color.Black,
                        fontSize = SIZE
                    )
                }

            else ->
                Box(m) {
                    val lines = x["lines"] as? List<*>
                    if (lines != null) {
                        Column { for (line in lines) Text(line as String, color = Color.Black, fontSize = SIZE) }
                    } else {
                        Text(e.text, color = Color.Black, fontSize = SIZE)
                    }
                }
        }
    }

    @Composable
    private fun Field(m: Modifier, initial: String, focused: Boolean, keyboard: Boolean) {
        val state = rememberTextFieldState(initial)
        val focus = remember { FocusRequester() }
        val controller = LocalSoftwareKeyboardController.current
        val windowFocused = LocalWindowInfo.current.isWindowFocused
        // A focused field shows the keyboard only when the stage says so (as Compose would on focus).
        BasicTextField(state, m.focusRequester(focus), keyboardOptions = KeyboardOptions(showKeyboardOnFocus = keyboard))
        LaunchedEffect(Unit) {
            if (focused) focus.requestFocus()
            if (keyboard) controller?.show()
        }
        // Asked again once the window has the focus: a request made before it can be lost there
        // (emulator round 10, step 119; the activity keeps the keyboard's state, StubActivity).
        LaunchedEffect(windowFocused) {
            if (keyboard && windowFocused) controller?.show()
        }
    }

    /** The open dialog, if any: a window above the stub's screen. */
    @OptIn(ExperimentalMaterial3Api::class)
    @Composable
    fun Windows(stub: StubApp) {
        val s = of(stub)
        val d = s.dialog ?: return
        val close = { s.dialog = null }
        when (d.string("dialog")) {
            "choice" -> {
                val options = d.list("options").map { it as String }
                val ids = if (d.has("ids")) d.list("ids").map { it as String } else options.map { optionId(it) }
                AlertDialog(
                    onDismissRequest = close,
                    confirmButton = {},
                    dismissButton = { TextButton(close, Modifier.testTag("choice-dialog-cancel")) { Text("Cancel") } },
                    modifier = Modifier.testTag("choice-dialog"),
                    title = { Text(d.string("title")) },
                    text = {
                        Column(Modifier.selectableGroup()) {
                            options.forEachIndexed { i, option ->
                                val marked = option == d.stringOrNull("marked")
                                Row(
                                    Modifier
                                        .testTag(ids[i])
                                        .fillMaxWidth()
                                        .selectable(selected = marked, role = Role.RadioButton) { stub.tapped(ids[i]) }
                                        .padding(8.dp)
                                ) {
                                    RadioButton(selected = marked, onClick = null)
                                    Text(option)
                                }
                            }
                        }
                    }
                )
            }

            "date" -> {
                val date = LocalDate.parse(d.string("date"))
                val from = if (d.has("from")) d.int("from") else 2000
                val to = if (d.has("to")) d.int("to") else 2100
                val state = rememberDatePickerState(
                    initialSelectedDateMillis = date.atStartOfDay(ZoneOffset.UTC).toInstant().toEpochMilli(),
                    yearRange = from..to
                )
                DatePickerDialog(
                    onDismissRequest = close,
                    confirmButton = { TextButton(close, Modifier.testTag("date-dialog-ok")) { Text("OK") } },
                    modifier = Modifier.testTag("date-dialog"),
                    dismissButton = { TextButton(close, Modifier.testTag("date-dialog-cancel")) { Text("Cancel") } }
                ) { DatePicker(state) }
            }

            "time" -> {
                val (h, min) = d.string("clock").split(':').map { it.toInt() }
                val state =
                    rememberTimePickerState(initialHour = h, initialMinute = min, is24Hour = if (d.has("is24")) d.boolean("is24") else true)
                TimePickerDialog(
                    onDismissRequest = close,
                    confirmButton = { TextButton(close, Modifier.testTag("time-dialog-ok")) { Text("OK") } },
                    title = { Text("Select time") },
                    modifier = Modifier.testTag("time-dialog"),
                    dismissButton = { TextButton(close, Modifier.testTag("time-dialog-cancel")) { Text("Cancel") } }
                ) { TimePicker(state) }
            }

            else -> throw IllegalArgumentException("the stub has no dialog ${d.string("dialog")}")
        }
    }

    /** The test id of a choice's option (STEPS.md 10.1). */
    fun optionId(option: String): String = "choice-option-" + option.lowercase().replace(Regex("[^\\p{L}\\p{N}]+"), "-").trim('-')

    /**
     * The texts' size, set as the app's theme sets every text's: Compose's semantics lay out a
     * text without a size of its own at 14 px rather than 14 sp, unlike the text drawn.
     */
    private val SIZE = 16.sp

    private fun dp(value: Any?) = ((value as Number).toFloat()).dp
}
