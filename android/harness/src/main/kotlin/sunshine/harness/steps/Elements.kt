package sunshine.harness.steps

import android.content.Intent
import android.provider.Settings
import android.text.format.DateFormat
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.SemanticsActions
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.semantics.getOrNull
import androidx.compose.ui.state.ToggleableState
import java.time.LocalDate
import java.time.LocalTime
import java.time.YearMonth
import java.time.format.DateTimeFormatter
import java.time.temporal.ChronoUnit
import java.util.Locale
import sunshine.harness.device.Device
import sunshine.harness.run.Count
import sunshine.harness.run.Registry
import sunshine.harness.run.RoleWord
import sunshine.harness.run.SettingsPage
import sunshine.harness.run.StepContext
import sunshine.harness.run.Target
import sunshine.harness.run.TextTolerance
import sunshine.harness.side.UiAction
import sunshine.harness.ui.A11y
import sunshine.harness.ui.Address
import sunshine.harness.ui.Controls
import sunshine.harness.ui.Node
import sunshine.harness.ui.Notes
import sunshine.harness.ui.Text
import sunshine.harness.ui.TextPattern
import sunshine.harness.world.RequestChecks

/**
 * The element checks of STEPS.md 6.10 (101, 103 to 120, 222, 225) and the accessibility checks
 * of 6.15 (185 to 188, 190), package 11. Each reads the tree, the world or the device at idle and
 * never waits (STEPS.md 5.2); its failure names what it expected and what it found.
 *
 * Readings that the rows leave to the definitions, each documented at its step:
 * - 101: "covered" is by a window above (a dialog, a popup) or, in the element's own window, by
 *   an element of STEPS.md 10.2 (a node with a test id) that is drawn after it (later in the
 *   tree's order, which is Compose's drawing order) and overlaps it.
 * - 111 to 113: what the app asked the platform to open is the device's record (`Device.Opened`:
 *   Robolectric's started activities on the JVM, an `ActivityMonitor` on the emulator).
 * - 115 to 117: Material 3's date and time pickers (design D8 2), read from their semantics.
 * - 119: the keyboard as the platform reports it to the app's window (the IME's insets).
 * - 225: the debug box's lines in the format of the website's decision 15
 *   (docs/implementation-overview.md), which binds the app (GEN-3).
 */
fun elementsSteps(r: Registry) = ElementsSteps.register(r)

private object ElementsSteps {
    fun register(r: Registry) {
        // 101 `{target} is fully visible`.
        r.step(101) {
            val target = param<Target>(0)
            val node = run.find.oneOrNull(target) ?: fail("$target is not on the screen, expected it to be fully visible")
            if (A11y.hiddenWithAncestors(node)) fail("$target is hidden, expected it to be fully visible")
            notFullyVisible(this, node)?.let { fail("$target is not fully visible: $it") }
        }

        // 103 `{target} shows {text} where:`.
        r.step(103) {
            val target = param<Target>(0)
            val pattern = param<String>(1)
            val node = run.find.one(target)
            val rows = patternRows(this)
            val actual = node.visibleText()
            val why =
                try {
                    TextPattern.mismatch(pattern, actual, rows, placeholders(this, pattern))
                } catch (e: TextPattern.Bad) {
                    fail("the step cannot be read: ${e.message}")
                }
            if (why != null) fail("$target shows `$actual`, which does not match `$pattern`: $why")
        }

        // 104 `{target} shows the lines:`.
        r.step(104) {
            val target = param<Target>(0)
            val node = run.find.one(target)
            val expected = column(this, "line")
            val actual = Text(run).rows(node)
            val equal = actual.size == expected.size && expected.zip(actual).all { (e, a) -> ElementRules.lineMatches(e, a) }
            if (!equal) fail("$target shows the lines ${quoted(actual)}, expected ${quoted(expected)}")
        }

        // 105 `{target} wraps into the lines( {text-tolerance}):`.
        r.step(105) {
            val target = param<Target>(0)
            val tolerance = if (has(1)) param<TextTolerance>(1) else null
            val node = run.find.one(target)
            val expected = column(this, "line")
            val actual = Text(run).lines(node)
            val equal = actual.size == expected.size &&
                expected.zip(actual).all { (e, a) -> if (tolerance == null) e == a else TextCompare.equalWithin(e, a, tolerance) }
            if (!equal) {
                fail(
                    "$target wraps into the lines ${quoted(actual)}, expected ${quoted(expected)}${tolerance?.let {
                        " ${arg(1).text}"
                    } ?: ""}"
                )
            }
        }

        // 106 `{target} is enabled/disabled`.
        r.step(106) {
            val target = param<Target>(0)
            val element = a11y(this).element(shown(this, target))
            val disabled = element.has(SemanticsProperties.Disabled)
            val expected = alt(0)
            if (disabled != (expected == "disabled")) fail("$target is ${if (disabled) "disabled" else "enabled"}, expected $expected")
        }

        // 107 `{target} is( not) selected`: a toggle segment, or an option marked in a choice dialog.
        r.step(107) {
            val target = param<Target>(0)
            val selected =
                selected(this, shown(this, target)) ?: fail("$target has no selected state: it is no toggle segment and no option")
            val not = opt(0)
            if (selected ==
                not
            ) {
                fail("$target is ${if (selected) "selected" else "not selected"}, expected it ${if (not) "not " else ""}to be")
            }
        }

        // 108 `{target} is on/off`: a switch.
        r.step(108) {
            val target = param<Target>(0)
            val element = a11y(this).element(shown(this, target))
            val state = a11y(this).merged(element.ui).firstNotNullOfOrNull { it.get(SemanticsProperties.ToggleableState) }
                ?: fail("$target has no on/off state: it is no switch")
            val actual = when (state) {
                ToggleableState.On -> "on"
                ToggleableState.Off -> "off"
                else -> "neither on nor off"
            }
            if (actual != alt(0)) fail("$target is $actual, expected ${alt(0)}")
        }

        // 109 `{target} has the keyboard focus`: it, or the field inside it, holds the input focus.
        r.step(109) {
            val target = param<Target>(0)
            val node = shown(this, target)
            val focused = node.withDescendants().any { it.state(SemanticsProperties.Focused) == true }
            if (!focused) {
                val holder = tree.nodes().firstOrNull { it.state(SemanticsProperties.Focused) == true }
                fail("$target does not have the keyboard focus; ${holder?.let { "it is on ${describe(this, it)}" } ?: "no element has it"}")
            }
        }

        // 110 `the search results are:`.
        r.step(110) { searchResults(this, 110, "search-result", "search results", "results") }

        // 264 `the recent entries are:` (FIND-8): as step 110, from `#search-recent-1` on.
        r.step(264) { searchResults(this, 264, "search-recent", "recent entries", "recent entries") }

        // 111 `the address {text} is opened outside the app`.
        r.step(111) {
            val expected = param<String>(0)
            val addresses = device.opened.all().filter { opensAddress(it) }
            val last = addresses.lastOrNull() ?: fail("no address has been opened outside the app, expected `$expected`")
            val actual = last.dataString ?: ""
            if (Address.serialize(actual) != Address.serialize(expected)) {
                fail("the address opened outside the app last is `$actual`, expected `$expected`")
            }
            // "The app's screen stays as it was": the app is still in front, not left or closed.
            val process = device.process
            if (!process.running || !process.inFront || run.probe.activity()?.finishing != false) {
                fail("`$actual` was opened, but the app's screen did not stay: the app is no longer in front")
            }
        }

        // 112 `no address has been opened outside the app`.
        r.step(112) {
            val addresses = device.opened.all().filter { opensAddress(it) }
            if (addresses.isNotEmpty()) {
                fail(
                    "the app has opened ${quoted(
                        addresses.map {
                            it.dataString ?: ""
                        }
                    )} outside the app, expected none"
                )
            }
        }

        // 113 `the system settings are opened at {settings-page}` (POS-2).
        r.step(113) {
            val page = param<SettingsPage>(0)
            val app = run.probe.packageName()
            val last =
                device.opened.all().lastOrNull()
                    ?: fail("nothing has been opened outside the app, expected ${page.words} of the system settings")
            val ok = when (page) {
                SettingsPage.APP ->
                    last.action == Settings.ACTION_APPLICATION_DETAILS_SETTINGS && last.dataString == "package:$app"

                SettingsPage.LOCATION -> last.action == Settings.ACTION_LOCATION_SOURCE_SETTINGS
            }
            if (!ok) {
                val expected = when (page) {
                    SettingsPage.APP -> "${Settings.ACTION_APPLICATION_DETAILS_SETTINGS} for package:$app"
                    SettingsPage.LOCATION -> Settings.ACTION_LOCATION_SOURCE_SETTINGS
                }
                fail(
                    "the last screen opened outside the app is ${describe(last)}, expected ${page.words} of the system settings ($expected)"
                )
            }
        }

        // 114 `the choice dialog {text} lists the options {text-list}, with {text} marked`.
        r.step(114) { choiceDialog(this) }

        // 115 `the date dialog is open at {date}`.
        r.step(115) {
            val date = param<LocalDate>(0)
            Pickers.checkDate(this, openDialog(this, "date-dialog", "the date dialog"), date)
        }

        // 116 `the clock dialog is open at {clock}`: that hour and minute, as a 24-hour clock.
        r.step(116) {
            val clock = param<LocalTime>(0)
            val dialog = openDialog(this, "time-dialog", "the clock dialog")
            Pickers.checkClock(this, dialog, clock)
        }

        // 117 `the date dialog offers the dates from {date} to {date}`: at least that range.
        r.step(117) {
            val from = param<LocalDate>(0)
            val to = param<LocalDate>(1)
            val dialog = openDialog(this, "date-dialog", "the date dialog")
            Pickers.checkRange(this, dialog, from, to)
        }

        // 118 `no dialog is shown`: no dialog of the app or of the platform.
        r.step(118) {
            val shown = dialogsShown(this)
            if (shown.isNotEmpty()) fail("${shown.joinToString(" and ")} ${if (shown.size == 1) "is" else "are"} shown, expected no dialog")
        }

        // 119 `the on-screen keyboard is( not) shown`.
        r.step(119) {
            val shown = Controls(run).keyboardShown()
            val not = opt(0)
            if (shown ==
                not
            ) {
                fail("the on-screen keyboard is ${if (shown) "shown" else "not shown"}, expected it ${if (not) "not " else ""}to be")
            }
        }

        // 120 `the screen holds no control other than {target-list}`.
        r.step(120) {
            val targets = param<List<Target>>(0)
            val allowed = targets.flatMap { run.find.all(it) }
            val others = a11y(this).controls().filter { control -> allowed.none { it.contains(control) } }
            if (others.isNotEmpty()) {
                fail(
                    "the screen holds ${if (others.size == 1) "a control" else "${others.size} controls"} other than ${arg(0).text}: " +
                        others.joinToString("; ") { describe(this, it) }
                )
            }
        }

        // 222 `{target} shows the text noted as {label}`.
        r.step(222) {
            val target = param<Target>(0)
            val label = param<String>(1)
            val node = run.find.one(target)
            val noted = Notes(run).text(label)
            val actual = node.visibleText()
            if (actual != noted) fail("$target shows `$actual`, expected the text noted as `$label`: `$noted`")
        }

        // 225 `the debug box counts {count} network/storage/memory/unavailable tile/tiles for the overlay/horizon`.
        r.step(225) { debugBox(this) }

        // 185 `the accessible name of {target} is {text}`.
        r.step(185) {
            val target = param<Target>(0)
            val expected = param<String>(1)
            val actual = a11y(this).name(shown(this, target))
            if (actual != expected) fail("the accessible name of $target is `$actual`, expected `$expected`")
        }

        // 186 `the accessible value of {target} is {text}`.
        r.step(186) {
            val target = param<Target>(0)
            val expected = param<String>(1)
            val actual = a11y(this).value(shown(this, target)) ?: fail("$target has no accessible value, expected `$expected`")
            if (actual != expected) fail("the accessible value of $target is `$actual`, expected `$expected`")
        }

        // 187 `{target} is announced as {role}`.
        r.step(187) {
            val target = param<Target>(0)
            val role = param<RoleWord>(1)
            val node = shown(this, target)
            if (!a11y(
                    this
                ).announcedAs(node, role)
            ) {
                fail("$target is announced as ${a11y(this).describeRole(node)}, expected ${role.words}")
            }
        }

        // 188 `{target} offers the accessibility actions {text-list}`.
        r.step(188) {
            val target = param<Target>(0)
            val expected = param<List<String>>(1)
            val actual = a11y(this).actions(shown(this, target))
            val missing = expected.filter { it !in actual }
            if (missing.isNotEmpty()) {
                fail(
                    "$target offers ${if (actual.isEmpty()) {
                        "no accessibility actions"
                    } else {
                        "the accessibility actions ${quoted(
                            actual
                        )}"
                    }}, " +
                        "expected ${quoted(expected)}"
                )
            }
        }

        // 190 `{target} is announced politely when it changes`: a polite live region.
        r.step(190) {
            val target = param<Target>(0)
            val mode = a11y(this).liveRegion(shown(this, target))
            when (mode) {
                null -> fail("$target is no live region: a change of it is not announced, expected it to be announced politely")
                LiveRegionMode.Polite -> Unit
                else -> fail("$target is announced assertively when it changes, expected politely")
            }
        }
    }

    private fun a11y(c: StepContext) = A11y(c.run)

    /** The one element of [target], shown (step 100's sense); fails otherwise. */
    private fun shown(c: StepContext, target: Target): Node {
        val node = c.run.find.one(target)
        if (A11y.hiddenWithAncestors(node)) c.fail("$target is hidden")
        return node
    }

    /** [node] for a failure: its test id, else its name and the test id of the nearest element around it that has one. */
    private fun describe(c: StepContext, node: Node): String {
        node.id?.let { return "`#$it` at ${node.describeBounds()}" }
        val name = A11y(c.run).name(node).ifEmpty { node.visibleText() }
        var p = node.ui.parent
        while (p != null && p.get(SemanticsProperties.TestTag) == null) p = p.parent
        val around = p?.get(SemanticsProperties.TestTag)?.let { " in `#$it`" } ?: ""
        return "`$name`$around at ${node.describeBounds()}"
    }

    private fun quoted(items: List<String>): String = if (items.isEmpty()) "none" else items.joinToString(", ") { "`$it`" }

    // --- 101 ------------------------------------------------------------------------------------

    private const val EPS = 0.5f

    private fun inside(outer: Rect, inner: Rect): Boolean =
        inner.left >= outer.left - EPS && inner.top >= outer.top - EPS && inner.right <= outer.right + EPS &&
            inner.bottom <= outer.bottom + EPS

    private fun overlaps(a: Rect, b: Rect): Boolean {
        val i = a.intersect(b)
        return i.width > EPS && i.height > EPS
    }

    private fun pt(c: StepContext, r: Rect): String {
        val d = c.tree.density
        return "[%.1f, %.1f, %.1f, %.1f pt]".format(java.util.Locale.ROOT, r.left / d, r.top / d, r.right / d, r.bottom / d)
    }

    /** Why [node] is not fully visible, or null when it is. */
    private fun notFullyVisible(c: StepContext, node: Node): String? {
        val bounds = node.boundsPx
        if (bounds.width <= 0f || bounds.height <= 0f) return "it has no size"
        val visible = node.visiblePx
        if (!inside(visible, bounds)) {
            val shownPart = if (visible.width <= 0f || visible.height <= 0f) "none" else pt(c, visible)
            return "of its bounds ${pt(
                c,
                bounds
            )} only $shownPart is shown: the rest lies outside its scrolling element, a container or its window"
        }
        val windows = c.tree.windows()
        val root = windows[node.window].root
        val window = Rect(
            root.positionOnScreen.x,
            root.positionOnScreen.y,
            root.positionOnScreen.x + root.sizePx.width,
            root.positionOnScreen.y + root.sizePx.height
        )
        if (!inside(window, bounds)) return "its bounds ${pt(c, bounds)} reach outside its window ${pt(c, window)}"
        val screen = Rect(0f, 0f, c.device.screen.widthPx.toFloat(), c.device.screen.heightPx.toFloat())
        if (!inside(screen, bounds)) return "its bounds ${pt(c, bounds)} reach outside the screen ${pt(c, screen)}"
        for (k in node.window + 1 until windows.size) {
            val above = windows[k].root
            val r = Rect(
                above.positionOnScreen.x,
                above.positionOnScreen.y,
                above.positionOnScreen.x + above.sizePx.width,
                above.positionOnScreen.y + above.sizePx.height
            )
            if (overlaps(r, bounds)) return "it is covered by a window above it (a dialog or a popup) at ${pt(c, r)}"
        }
        val nodes = c.tree.nodes()
        val index = nodes.indexOfFirst { it.semanticsId == node.semanticsId && it.window == node.window }
        for (other in nodes.drop(index + 1)) {
            if (other.window != node.window || other.id == null || node.contains(other)) continue
            if (A11y.hiddenWithAncestors(other)) continue
            if (overlaps(
                    other.visiblePx,
                    bounds
                )
            ) {
                return "it is covered by `#${other.id}` at ${pt(c, other.visiblePx)}, which is drawn above it"
            }
        }
        return null
    }

    // --- 103 to 105 ---------------------------------------------------------------------------------

    /** The rows of step 103's table: `placeholder`, `value`, optional `tolerance`. */
    private fun patternRows(c: StepContext): List<TextPattern.Row> {
        val table = c.table
        if (table.isEmpty()) c.fail("the step has no table")
        val header = table[0]
        val unknown = header.filter { it !in setOf("placeholder", "value", "tolerance") }
        if (unknown.isNotEmpty() || "placeholder" !in header || "value" !in header) {
            c.fail("the table's columns are ${quoted(header)}; step 103 has `placeholder`, `value` and optionally `tolerance`")
        }
        val p = header.indexOf("placeholder")
        val v = header.indexOf("value")
        val t = header.indexOf("tolerance")
        return table.drop(1).map { TextPattern.Row(it[p], it[v], if (t >= 0) it[t] else "") }
    }

    /** The values of `<version>` and `<application id>`, read only when [text] holds one. */
    private fun placeholders(c: StepContext, text: String): Map<String, String> =
        if (RequestChecks.KNOWN_PLACEHOLDERS.any { it in text }) c.run.probe.placeholders() else emptyMap()

    /** The column [name] of the step's table, the rows below the header. */
    private fun column(c: StepContext, name: String): List<String> {
        val table = c.table
        val i = table.firstOrNull()?.indexOf(name) ?: -1
        if (i < 0) c.fail("the step's table has no column `$name`")
        return table.drop(1).map { it[i] }
    }

    // --- 107 ------------------------------------------------------------------------------------

    /** Whether [node] is selected (a segment's or an option's selected state, else its toggle), or null without either. */
    private fun selected(c: StepContext, node: Node): Boolean? {
        val a = A11y(c.run)
        val heard = a.merged(a.element(node).ui)
        heard.firstNotNullOfOrNull { it.get(SemanticsProperties.Selected) }?.let { return it }
        return heard.firstNotNullOfOrNull { it.get(SemanticsProperties.ToggleableState) }?.let { it == ToggleableState.On }
    }

    // --- 110 and 264 ----------------------------------------------------------------------------

    private val RESULT_PARTS = listOf("title", "line", "distance")

    /**
     * Steps 110 and 264: the entries `#<prefix>-1` onwards hold exactly the table's rows, in order,
     * each column compared with the part `-title`, `-line` or `-distance` (STEPS section 10).
     */
    private fun searchResults(c: StepContext, step: Int, prefix: String, what: String, short: String) {
        val table = c.table
        val header = table.firstOrNull() ?: c.fail("the step has no table")
        val unknown = header.filter { it !in RESULT_PARTS }
        if (unknown.isNotEmpty() ||
            header.isEmpty()
        ) {
            c.fail("the table's columns are ${quoted(header)}; step $step has `title`, `line` and `distance`")
        }
        val rows = table.drop(1)
        val shown = shownResults(c, prefix)
        fun summary() = if (shown.isEmpty()) {
            "no $short are shown"
        } else {
            "the $short shown are " +
                shown.indices.joinToString("; ") { i -> header.joinToString(" | ") { "`${part(c, prefix, i + 1, it) ?: "-"}`" } }
        }
        if (shown.size != rows.size) c.fail("${shown.size} $what are shown, expected ${rows.size}: ${summary()}")
        for ((i, row) in rows.withIndex()) {
            for ((k, column) in header.withIndex()) {
                val actual = part(c, prefix, i + 1, column)
                if (actual != row[k]) {
                    c.fail(
                        "`#$prefix-${i + 1}-$column` ${if (actual == null) "is not shown" else "shows `$actual`"}, expected `${row[k]}`: ${summary()}"
                    )
                }
            }
        }
    }

    /** The entries shown, from `#<prefix>-1` on, until the first that is not shown. */
    private fun shownResults(c: StepContext, prefix: String): List<Node> {
        val out = ArrayList<Node>()
        while (true) {
            val node = c.run.find.oneOrNull(Target.Id("$prefix-${out.size + 1}")) ?: break
            if (A11y.hiddenWithAncestors(node)) break
            out += node
        }
        return out
    }

    private fun part(c: StepContext, prefix: String, n: Int, column: String): String? {
        val node = c.run.find.oneOrNull(Target.Id("$prefix-$n-$column")) ?: return null
        if (A11y.hiddenWithAncestors(node)) return null
        return node.visibleText()
    }

    // --- 111 to 113 -------------------------------------------------------------------------------

    /** An address opened outside the app: a view of a link's address (the device's browser). */
    private fun opensAddress(intent: Intent): Boolean = intent.action == Intent.ACTION_VIEW && intent.data != null

    private fun describe(intent: Intent): String = "`${intent.action}`${intent.dataString?.let { " for `$it`" } ?: ""}"

    // --- 114 to 118 -------------------------------------------------------------------------------

    /** The element [id] of an open dialog, shown; fails when it is not open. */
    private fun openDialog(c: StepContext, id: String, what: String): Node {
        val node = c.run.find.oneOrNull(Target.Id(id)) ?: c.fail("$what is not open: no element `#$id` on the screen")
        if (A11y.hiddenWithAncestors(node)) c.fail("$what is not open: `#$id` is hidden")
        return node
    }

    private fun choiceDialog(c: StepContext) {
        val title = c.param<String>(0)
        val expected = c.param<List<String>>(1)
        val marked = c.param<String>(2)
        val dialog = openDialog(c, "choice-dialog", "the choice dialog `$title`")
        val options = dialog.withDescendants().filter { n ->
            n.id?.startsWith("choice-option-") == true && !A11y.hiddenWithAncestors(n)
        }
        val texts = options.map { it.visibleText() }
        val actualTitle = dialog.withDescendants()
            .filter { n -> options.none { it.contains(n) } }
            .flatMap { it.ownText() }
            .map { Node.normalize(it) }
            .firstOrNull { it.isNotEmpty() }
        if (actualTitle != title) c.fail("the choice dialog is titled `${actualTitle ?: ""}`, expected `$title`")
        if (texts != expected) c.fail("the choice dialog `$title` lists the options ${quoted(texts)}, expected ${quoted(expected)}")
        for ((i, option) in options.withIndex()) {
            val id = ElementRules.optionId(texts[i])
            if (option.id != id) c.fail("the option `${texts[i]}` carries the test id `#${option.id}`, expected `#$id` (STEPS.md 10.1)")
        }
        val markedNow = options.indices.filter { selected(c, options[it]) == true }.map { texts[it] }
        if (markedNow != listOf(marked)) c.fail("the choice dialog `$title` marks ${quoted(markedNow)}, expected `$marked` alone")
    }

    /** The dialogs shown now, described: the app's (a window that Compose marks as a dialog) and the platform's. */
    private fun dialogsShown(c: StepContext): List<String> {
        val out = ArrayList<String>()
        val nodes = c.tree.nodes()
        for (window in nodes.map { it.window }.distinct()) {
            val inWindow = nodes.filter { it.window == window }
            if (inWindow.none { it.has(SemanticsProperties.IsDialog) }) continue
            val id = inWindow.firstNotNullOfOrNull { it.id }
            val text = inWindow.flatMap { it.ownText() }.firstOrNull { it.isNotBlank() }
            out +=
                "the app's dialog ${id?.let {
                    "`#$it`"
                } ?: ""}${text?.let { " `${Node.normalize(it)}`" } ?: ""}".replace("dialog  ", "dialog ")
        }
        if (c.device.positions.dialog.shown()) out += "the platform's dialog that asks for location access"
        if (c.device.kind == Device.Kind.EMULATOR &&
            c.device.notices.notifyDialog.shown()
        ) {
            out += "the platform's dialog that asks to allow notifications"
        }
        return out
    }

    // --- 225 ------------------------------------------------------------------------------------

    /**
     * Step 225 reads the debug box's text (never the app's counters), in the app's format, which
     * is the website's decision 15: a line `Overlay tiles` and a line `Horizon tiles`, each
     * followed (after an optional `:`) by `network <n>, storage <n>, memory <n>, unavailable <n>`.
     * A source that the line does not give counts as 0; a box without the line fails.
     */
    private fun debugBox(c: StepContext) {
        val count = c.param<Count>(0)
        val source = c.alt(0) ?: c.fail("the step names no data source")
        val purpose = c.alt(2) ?: c.fail("the step names neither the overlay nor the horizon")
        val box = c.run.find.oneOrNull(Target.Id("debug-box")) ?: c.fail("`#debug-box` is not on the screen, so it counts no tiles")
        if (A11y.hiddenWithAncestors(box)) c.fail("`#debug-box` is hidden, so it counts no tiles")
        val heading = if (purpose == "overlay") "Overlay tiles" else "Horizon tiles"
        val lines = Text(c.run).rows(box)
        val line = lines.firstOrNull { it.startsWith(heading) }
            ?: c.fail("`#debug-box` has no line `$heading`: its lines are ${quoted(lines)}")
        val counts = ElementRules.tileCounts(line.removePrefix(heading))
        val actual = counts[source] ?: 0
        if (!count.holds(
                actual
            )
        ) {
            c.fail(
                "the debug box counts $actual $source ${if (actual == 1) "tile" else "tiles"} for the $purpose (`$line`), expected $count"
            )
        }
    }
}

/** The rules of the element steps that read words, apart from the tree (unit-tested). */
internal object ElementRules {
    /** A row of step 104: `<name>` matches any text, the rest exactly. */
    fun lineMatches(expected: String, actual: String): Boolean {
        val pattern = Regex("<[^<>]+>").split(expected).joinToString(".*") { Regex.escape(it) }
        return Regex(pattern, RegexOption.DOT_MATCHES_ALL).matches(actual)
    }

    /** The test id of a choice's option (STEPS.md 10.1). */
    fun optionId(option: String): String = "choice-option-" + option.lowercase().replace(Regex("[^\\p{L}\\p{N}]+"), "-").trim('-')

    /**
     * The counts of a tiles line of the debug box (step 225), by source, from the rest of the
     * line after its heading: `network <n>, storage <n>, memory <n>, unavailable <n>` (the
     * website's decision 15), a `:` after a source's name allowed. A source the line leaves out
     * is not in the map (it counts as 0).
     */
    fun tileCounts(rest: String): Map<String, Int> {
        val out = HashMap<String, Int>()
        for (m in Regex("\\b(network|storage|memory|unavailable):? (\\d+)").findAll(rest)) out[m.groupValues[1]] = m.groupValues[2].toInt()
        return out
    }
}

/**
 * Material 3's date and time pickers in the app's dialogs (design D8 2), read from their semantics
 * as an accessibility service reads them. Texts in the device's language come from the same
 * skeletons as Material 3's own (its calendar model formats with `getBestDateTimePattern`).
 */
private object Pickers {
    /** A day's full name (the day cells' text and the headline's description), and a month's header. */
    private const val DAY = "yMMMMEEEEd"
    private const val MONTH = "yMMMM"

    private fun locale(c: StepContext): Locale = c.run.probe.locale() ?: Locale.getDefault()

    private fun formatter(locale: Locale, skeleton: String): DateTimeFormatter =
        DateTimeFormatter.ofPattern(DateFormat.getBestDateTimePattern(locale, skeleton), locale)

    /** Whether [text] names [full]: equal, or ending with it after a separator (`Today, …`, `Current selection: …`). */
    private fun names(text: String, full: String): Boolean =
        text == full || (text.endsWith(full) && text.length > full.length && !text[text.length - full.length - 1].isLetterOrDigit())

    /**
     * 115: the selected date is the day cell marked selected in the month shown; when the month
     * shown does not hold it, the headline's description (`Current selection: …`).
     */
    fun checkDate(c: StepContext, dialog: Node, date: LocalDate) {
        val full = formatter(locale(c), DAY).format(date)
        val nodes = dialog.withDescendants()
        val cells = nodes.filter { it.state(SemanticsProperties.Selected) == true }.flatMap { it.ownText() }.filter { it.isNotBlank() }
        val readings = cells.ifEmpty {
            nodes.filter { it.has(SemanticsProperties.LiveRegion) }.flatMap {
                it.state(SemanticsProperties.ContentDescription)
                    ?: emptyList()
            }
        }
        if (readings.none { names(it, full) }) {
            val actual = if (readings.isEmpty()) "no date selected" else "${readings.joinToString(", ") { "`$it`" }} selected"
            c.fail("the date dialog has $actual, expected $date (`$full`)")
        }
    }

    /**
     * 116: the hour and the minute are the two selectors of the dial (or the two fields of the
     * keyboard form), in their order; a 24-hour clock offers no AM/PM choice (no text of the
     * device's AM/PM names), and while its dial shows the hours they are 0 to 23.
     */
    fun checkClock(c: StepContext, dialog: Node, clock: LocalTime) {
        val nodes = dialog.withDescendants()
        val selectors = nodes.filter { n ->
            (n.state(SemanticsProperties.Role) == Role.RadioButton && n.has(SemanticsProperties.Selected) && number(text(n)) != null) ||
                n.state(SemanticsProperties.EditableText)?.text?.let { number(it) } != null
        }
        if (selectors.size < 2) c.fail("the clock dialog shows no hour and minute (${selectors.size} of the two selectors found)")
        val (hourNode, minuteNode) = selectors
        val hour = number(text(hourNode))
        val minute = number(text(minuteNode))
        val shown = "%s:%s".format(text(hourNode), text(minuteNode))
        if (hour != clock.hour || minute != clock.minute) c.fail("the clock dialog is open at $shown, expected $clock")
        val periods = (java.text.DateFormatSymbols.getInstance(locale(c)).amPmStrings.toList() + listOf("AM", "PM")).toSet()
        val period = nodes.flatMap { it.ownText() }.filter { Node.normalize(it) in periods }
        if (period.isNotEmpty()) {
            c.fail(
                "the clock dialog offers an AM/PM choice (${period.distinct().joinToString(", ") {
                    "`$it`"
                }}), expected a 24-hour clock"
            )
        }
        if (hourNode.state(SemanticsProperties.Selected) == true) {
            val inSelectors = { n: Node -> selectors.any { it.contains(n) } }
            val dial = nodes.filter {
                it.has(SemanticsProperties.Selected) && !inSelectors(it) &&
                    it.state(SemanticsProperties.Role) != Role.RadioButton
            }
                .mapNotNull { n ->
                    n.withDescendants().flatMap {
                        (it.state(SemanticsProperties.ContentDescription) ?: emptyList()) +
                            it.ownText()
                    }.firstNotNullOfOrNull { number(it) }
                }
            if (dial.isNotEmpty() && dial.toSet() != (0..23).toSet()) {
                c.fail("the clock dialog's dial offers the hours ${dial.sorted().joinToString(", ")}, expected 0 to 23 (a 24-hour clock)")
            }
        }
    }

    /** The texts of [n] and the nodes inside it, joined. */
    private fun text(n: Node): String = n.state(SemanticsProperties.EditableText)?.text
        ?: n.withDescendants().flatMap { it.ownText() }.joinToString("") { Node.normalize(it) }

    /** The first run of digits in [text] (any script's digits), or null. */
    private fun number(text: String): Int? {
        val digits = Regex("\\p{Nd}+").find(text)?.value ?: return null
        return digits.map { it.digitToInt() }.fold(0) { acc, d -> acc * 10 + d }
    }

    /**
     * 117: the months the dialog's month list holds. Material 3 shows one month at a time in a
     * list whose length (its collection's size) is the number of months it offers; the check
     * scrolls the list to its first month with the list's own accessibility action, reads that
     * month's header, and scrolls back to the month it showed. Every day of a month it offers can
     * be picked (the app restricts no days).
     */
    fun checkRange(c: StepContext, dialog: Node, from: LocalDate, to: LocalDate) {
        val f = formatter(locale(c), MONTH)
        val pager = dialog.withDescendants().firstOrNull { n ->
            val info = n.state(SemanticsProperties.CollectionInfo)
            info != null && n.has(SemanticsActions.ScrollToIndex) && maxOf(info.rowCount, info.columnCount) > 1
        } ?: c.fail("the date dialog shows no list of months (is its year list or its text field shown?)")
        val info = pager.state(SemanticsProperties.CollectionInfo)!!
        val count = maxOf(info.rowCount, info.columnCount)
        val shown = month(c, f)
        c.run.appCode { c.run.ui.perform(pager.ui, UiAction.ScrollToIndex(0)) } ?: c.fail("the date dialog's list of months cannot scroll")
        c.run.waitIdle()
        val first = month(c, f)
        val back = ChronoUnit.MONTHS.between(first, shown).toInt()
        // The list as it is after the first scroll: the one read before it is of the state before.
        val again = c.run.tree.nodes().firstOrNull { it.window == pager.window && it.semanticsId == pager.semanticsId }
            ?: c.fail("the date dialog's list of months is gone after it scrolled")
        c.run.appCode { c.run.ui.perform(again.ui, UiAction.ScrollToIndex(back)) }
        c.run.waitIdle()
        val last = first.plusMonths(count - 1L)
        if (first > YearMonth.from(from) || last < YearMonth.from(to)) {
            c.fail("the date dialog offers the months from $first to $last, expected at least the dates from $from to $to")
        }
    }

    /** The month that the open date dialog shows, from its header. */
    private fun month(c: StepContext, f: DateTimeFormatter): YearMonth {
        val dialog = c.run.find.oneOrNull(Target.Id("date-dialog")) ?: c.fail("the date dialog closed")
        val texts = dialog.withDescendants().flatMap { it.ownText() }.map { Node.normalize(it) }
        return texts.firstNotNullOfOrNull { t -> runCatching { YearMonth.parse(t, f) }.getOrNull() }
            ?: c.fail("the date dialog shows no month header (texts: ${texts.joinToString(", ") { "`$it`" }})")
    }
}
