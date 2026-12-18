package sunshine.harness.steps

import androidx.compose.ui.semantics.SemanticsNode
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.semantics.getOrNull
import java.time.LocalDate
import java.time.LocalTime
import sunshine.harness.run.Dir
import sunshine.harness.run.Registry
import sunshine.harness.run.StepContext
import sunshine.harness.run.Target
import sunshine.harness.ui.Controls
import sunshine.harness.ui.Node
import sunshine.harness.ui.Notes

/**
 * The steps of taps, typing, keys and controls (package 10, STEPS.md 6.9): drags (80), back
 * (81), dialogs (82), notices (83), typing (84, 85, 94), keys (86), the screen reader's actions
 * (87), switches (88), sliders (89 to 91), the date and clock dialogs (92, 93, 95, 96), choices
 * (97), scrolling (98, 99), and the notes that later steps compare (221). Each acts as a user
 * does, through `ui/Controls.kt`; the run then waits for idle (STEPS.md 5.2).
 */
fun controlsSteps(r: Registry) = ControlsSteps.register(r)

private object ControlsSteps {
    fun register(r: Registry) {
        // 80 `the user drags {target} {n} pt {dir}` (σ): one drag from the element's centre.
        r.step(80) { controls().drag(target(0), param<Dir>(2), param<Double>(1)) }

        // 81 `the user goes back`: the system back (VIEW-2, ANDROID-3).
        r.step(81) { controls().back() }

        // 82 `the user taps outside the dialog`.
        r.step(82) { controls().tapOutsideDialog() }

        // 83 `the user dismisses {target}`: swipes a short notice away as the platform offers (POS-3).
        r.step(83) { controls().dismiss(target(0)) }

        // 84 `the user types {text}( in {target})`: a character at a time, each a change (FIND-2), all at the current S.
        r.step(84) {
            val text = param<String>(0)
            if (has(1)) controls().type(text, target(1)) else controls().type(text)
        }

        // 85 `the user replaces the text of {target} with {text}`: one change of the whole text.
        r.step(85) { controls().replaceText(target(0), param<String>(1)) }

        // 86 `the user presses {text}( on {target})` (σ on #map): a key of a hardware keyboard.
        r.step(86) {
            val target = if (has(1)) target(1) else null
            if (target != null) settle = onMap(target)
            val focused = controls().press(param<String>(0), target)
            if (target == null && focused != null) settle = onMap(focused)
        }

        // 87 `the user performs the accessibility action {text} on {target}` (σ on #map).
        r.step(87) {
            val target = target(1)
            settle = onMap(target)
            controls().accessibilityAction(target, param<String>(0))
        }

        // 88 `the user turns {target} on/off`: taps the switch unless it is already in that state.
        r.step(88) { controls().turn(target(0), alt(0) == "on") }

        // 89 `the user moves the slider {target} to {text}`: drags to that stop and lets go.
        r.step(89) { controls().slide(target(0), param<String>(1), hold = false) }

        // 90 `the user moves the slider {target} to {text} without letting go`.
        r.step(90) { controls().slide(target(0), param<String>(1), hold = true) }

        // 91 `the user lets go of the slider`.
        r.step(91) { controls().letGo() }

        // 92 `the user picks {date} in the date dialog`: with the dialog's own controls, without confirming (INFO-4).
        r.step(92) { controls().pickDate(param<LocalDate>(0)) }

        // 93 `the user picks {clock} in the clock dialog`: hour and minute, without confirming.
        r.step(93) { controls().pickClock(param<LocalTime>(0)) }

        // 94 `the user searches for {text}` (+1 s): taps #coordinates-label, types the text (84), then 1 s passes.
        r.step(94) {
            tapId("coordinates-label")
            idle()
            controls().type(param<String>(0))
            advance(SEARCH_PAUSE_MS)
        }

        // 95 `the user selects the date {date}`: taps #date-button, picks the date, taps #date-dialog-ok.
        r.step(95) {
            tapId("date-button")
            idle()
            controls().pickDate(param<LocalDate>(0))
            tapId("date-dialog-ok")
        }

        // 96 `the user selects the time {clock}`: taps #selected-time, picks the time (93), taps #time-dialog-ok.
        r.step(96) {
            tapId("selected-time")
            idle()
            controls().pickClock(param<LocalTime>(0))
            tapId("time-dialog-ok")
        }

        // 97 `the user chooses {text} for {text}`: on the Settings page, the entry, then the option (CFG-1).
        r.step(97) { controls().choose(param<String>(0), param<String>(1)) }

        // 98 `the user scrolls {target} up/down by {n} pt`.
        r.step(98) { controls().scroll(target(0), down = alt(0) == "down", pt = param<Double>(1)) }

        // 99 `the user scrolls {target} until {target} is in view`.
        r.step(99) { controls().scrollUntil(target(0), param<Target>(1)) }

        // 221 `the text/bounds of {target} is/are noted as {label}`: for steps 222 and 226.
        r.step(221) {
            val node = target(0)
            val label = param<String>(1)
            if (alt(0) == "text") Notes(run).noteText(label, node) else Notes(run).noteBounds(label, node)
        }
    }

    private fun StepContext.controls() = Controls(run)

    /** The element of the target parameter [i]. */
    private fun StepContext.target(i: Int): Node = run.find.one(param<Target>(i))

    private fun StepContext.tapId(id: String) = run.find.tap(run.find.one(Target.Id(id)))

    /** σ on `#map` (steps 86, 87): the element is the map or lies in it. */
    private fun onMap(node: Node): Boolean {
        var n: SemanticsNode? = node.sn
        while (n != null) {
            if (n.config.getOrNull(SemanticsProperties.TestTag) == "map") return true
            n = n.parent
        }
        return false
    }

    /** The second that step 94 lets pass after typing. */
    private const val SEARCH_PAUSE_MS = 1_000L
}
