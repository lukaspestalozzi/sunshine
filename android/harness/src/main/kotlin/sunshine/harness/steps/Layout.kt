package sunshine.harness.steps

import android.view.View
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.semantics.ScrollAxisRange
import androidx.compose.ui.semantics.SemanticsActions
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.semantics.getOrNull
import androidx.compose.ui.text.TextLayoutResult
import java.util.Locale
import kotlin.math.abs
import kotlin.math.max
import kotlin.math.min
import sunshine.app.testhook.SunshineSemantics
import sunshine.app.testhook.TestIds
import sunshine.harness.run.PointSpec
import sunshine.harness.run.Registry
import sunshine.harness.run.Side
import sunshine.harness.run.StepContext
import sunshine.harness.run.Target
import sunshine.harness.run.Tolerance
import sunshine.harness.ui.A11y
import sunshine.harness.ui.Boxes
import sunshine.harness.ui.Colours
import sunshine.harness.ui.Contrast
import sunshine.harness.ui.Fonts
import sunshine.harness.ui.Gestures
import sunshine.harness.ui.Hatching
import sunshine.harness.ui.Node
import sunshine.harness.ui.Notes
import sunshine.harness.ui.Pixels
import sunshine.harness.ui.Symbols

/**
 * The layout and drawing checks of STEPS.md 6.11 (124 to 140, 226 to 230, 232, 233, 250),
 * package 12. Each reads the tree and the screen's shot at idle and never waits (STEPS.md 5.2);
 * its failure names what it expected and what it found. Boxes are in pt, on the screen
 * (`ui/Boxes.kt`); pixels come from the whole screen's shot (`ui/Pixels.kt`).
 *
 * Readings that the rows leave to the definitions, each documented at its step:
 * - Sizes and distances are met within ±0.5 pt unless a tolerance is given (6.11), also the sizes
 *   of 127 (at least) and 227 (or more, or less), and the font size of 138.
 * - Two boxes overlap (129, 229) when they share an area more than 0.5 pt deep both ways; boxes
 *   that only touch do not.
 * - 132: a text is cut off when its layout ellipsizes a line or overflows its box, or when less of
 *   it is visible than its box, other than by a scrolling element around it.
 * - 140: the pixels with the focus and without it are compared by clearing the focus for one
 *   frame and giving it back (the step's only change, undone before it ends).
 * - 233: an icon is a node that exposes `symbol` or `symbol-set`; at least one must be shown.
 */
fun layoutSteps(r: Registry) = LayoutSteps.register(r)

private object LayoutSteps {
    private const val EPS = Boxes.EPS

    fun register(r: Registry) {
        // 124 `{target} lies {side} {target}( at least {n} pt apart)`. An element inside a
        // scrolling element is measured in that element's content, scrolled out or not
        // (`Boxes.laidOut`).
        r.step(124) {
            val boxes = Boxes(run)
            val a = param<Target>(0)
            val side = param<Side>(1)
            val b = param<Target>(2)
            val gap = if (has(3)) param<Double>(3).toFloat() else 0f
            val (_, ba) = boxes.shownLaidOut(a)
            val (_, bb) = boxes.shownLaidOut(b)
            val actual = Boxes.gapOn(ba, side.words, bb)
            if (actual < gap - EPS) {
                fail(
                    "$a ${Boxes.describe(ba)} does not lie ${side.words} $b ${Boxes.describe(bb)}" +
                        (if (gap > 0f) " at least ${Boxes.pt(gap)} apart" else "") + ": " +
                        (if (actual < 0f) "it reaches ${Boxes.pt(-actual)} past its edge" else "the gap is ${Boxes.pt(actual)}")
                )
            }
        }

        // 125 `{target} and {target} share their left/right/top/bottom edge`.
        r.step(125) {
            val boxes = Boxes(run)
            val a = param<Target>(0)
            val b = param<Target>(1)
            val edge = alt(0) ?: fail("the step names no edge")
            val (_, ba) = boxes.shown(a)
            val (_, bb) = boxes.shown(b)
            val ea = edgeOf(ba, edge)
            val eb = edgeOf(bb, edge)
            if (abs(ea - eb) > EPS) {
                fail(
                    "$a's $edge edge lies at ${Boxes.pt(
                        ea
                    )} and $b's at ${Boxes.pt(eb)}, ${Boxes.pt(abs(ea - eb))} apart, expected the same within ±0.5 pt"
                )
            }
        }

        // 126 `{target} is {n} × {n} pt( {tolerance})`: its visible bounds' width and height.
        r.step(126) {
            val target = param<Target>(0)
            val w = param<Double>(1).toFloat()
            val h = param<Double>(2).toFloat()
            val tol = if (has(3)) ptTolerance(this, param(3)) else EPS
            val (_, b) = Boxes(run).shown(target)
            if (abs(b.width - w) > tol || abs(b.height - h) > tol) {
                fail("$target is ${size(b.width, b.height)}, expected ${size(w, h)} within ±${num(tol)} pt")
            }
        }

        // 127 `{target} is at least {n} × {n} pt to touch`: its touch target (LOOK-5), within ±0.5 pt.
        r.step(127) {
            val target = param<Target>(0)
            val w = param<Double>(1).toFloat()
            val h = param<Double>(2).toFloat()
            val boxes = Boxes(run)
            // The touch target is the element's, wherever it lies: also scrolled out of view.
            val t = boxes.touch(present(this, target))
            if (t.width < w - EPS || t.height < h - EPS) {
                fail("$target's touch target is ${size(t.width, t.height)} ${Boxes.describe(t)}, expected at least ${size(w, h)}")
            }
        }

        // 128 `the compact/wide layout is shown`: the two layouts of VIEW-11, as the row says.
        r.step(128) {
            val boxes = Boxes(run)
            val crosshair = boxes.crosshairBox()
            when (alt(0)) {
                "compact" -> {
                    val window = boxes.window()
                    val (_, panel) = boxes.shown(Target.Id(TestIds.SUN_PANEL))
                    if (panel.bottom < window.bottom - EPS) {
                        fail(
                            "the compact layout is not shown: `#sun-panel` ${Boxes.describe(
                                panel
                            )} ends ${Boxes.pt(window.bottom - panel.bottom)} above the window's bottom edge at ${Boxes.pt(window.bottom)}"
                        )
                    }
                    for (id in listOf(TestIds.COORDINATES_LABEL, TestIds.OVERLAY_TOGGLE)) {
                        val (_, b) = boxes.shown(Target.Id(id))
                        if (b.bottom > crosshair.top + EPS) {
                            fail(
                                "the compact layout is not shown: `#$id` ${Boxes.describe(
                                    b
                                )} does not lie above the crosshair's box ${Boxes.describe(crosshair)}"
                            )
                        }
                    }
                }

                "wide" -> {
                    val floating = boxes.floating()
                    var left = 0
                    var right = 0
                    for ((id, node) in floating) {
                        val b = boxes.box(node)
                        when {
                            b.right <= crosshair.left + EPS -> left++

                            b.left >= crosshair.right - EPS -> right++

                            else -> fail(
                                "the wide layout is not shown: `#$id` ${Boxes.describe(
                                    b
                                )} lies neither left nor right of the crosshair's box ${Boxes.describe(crosshair)}"
                            )
                        }
                    }
                    if (left == 0 || right == 0) {
                        fail(
                            "the wide layout is not shown: $left floating elements lie left of the crosshair's box and $right right of it, expected at least one on each side"
                        )
                    }
                }

                else -> fail("the step names no layout")
            }
        }

        // 129 `the floating elements are at least {n} pt apart and do not overlap`.
        r.step(129) {
            val n = param<Double>(0).toFloat()
            val boxes = Boxes(run)
            val floating = boxes.floating().map { (id, node) -> Triple(id, boxes.box(node), boxes.touch(node)) }
            if (floating.isEmpty()) fail("no floating element is shown")
            for (i in floating.indices) {
                for (j in i + 1 until floating.size) {
                    val (ia, ba, ta) = floating[i]
                    val (ib, bb, tb) = floating[j]
                    val gap = Boxes.separation(ba, bb)
                    if (gap < n - EPS) {
                        fail(
                            "`#$ia` ${Boxes.describe(
                                ba
                            )} and `#$ib` ${Boxes.describe(
                                bb
                            )} are ${if (gap < 0) "overlapping" else Boxes.pt(gap) + " apart"}, expected at least ${Boxes.pt(n)}"
                        )
                    }
                    if (Boxes.overlap(ta, tb)) {
                        fail("the touch targets of `#$ia` ${Boxes.describe(ta)} and `#$ib` ${Boxes.describe(tb)} overlap")
                    }
                }
            }
        }

        // 130 `every floating element lies inside the safe area, at least {n} pt from its edges`.
        r.step(130) {
            val n = param<Double>(0).toFloat()
            val boxes = Boxes(run)
            val safe = boxes.safeArea()
            val window = boxes.window()
            val floating = boxes.floating()
            if (floating.isEmpty()) fail("no floating element is shown")
            for ((id, node) in floating) {
                val box = boxes.box(node)
                // The docked panel of the compact layout counts by its content (the row).
                val docked = id == TestIds.SUN_PANEL && box.bottom >= window.bottom - EPS
                val counted = if (docked) boxes.contentOf(node) ?: fail("the docked `#sun-panel` shows no content") else box
                if (!Boxes.inside(safe, counted, n)) {
                    fail(
                        "`#$id` ${if (docked) "(docked, by its content) " else ""}${Boxes.describe(
                            counted
                        )} is not inside the safe area ${Boxes.describe(safe)} at least ${Boxes.pt(n)} from its edges"
                    )
                }
                val touchers = if (docked) touchersIn(node) else listOf(node)
                for (t in touchers) {
                    val touch = boxes.touch(t)
                    if (!Boxes.inside(safe, touch)) {
                        fail(
                            "the touch target of ${if (t === node) "`#$id`" else "$t in `#$id`"} ${Boxes.describe(
                                touch
                            )} is not inside the safe area ${Boxes.describe(safe)}"
                        )
                    }
                }
            }
        }

        // 131 `no floating element lies within {n} pt of the crosshair's box`.
        r.step(131) {
            val n = param<Double>(0).toFloat()
            val boxes = Boxes(run)
            val crosshair = boxes.crosshairBox()
            for ((id, node) in boxes.floating()) {
                val b = boxes.box(node)
                val gap = Boxes.separation(b, crosshair)
                if (gap < n - EPS) {
                    fail(
                        "`#$id` ${Boxes.describe(
                            b
                        )} lies ${if (gap < 0) {
                            "over"
                        } else {
                            Boxes.pt(
                                gap
                            ) + " from"
                        }} the crosshair's box ${Boxes.describe(crosshair)}, expected at least ${Boxes.pt(n)} away"
                    )
                }
            }
        }

        // 132 `no text on the screen is truncated or cut off`.
        r.step(132) {
            val fonts = Fonts(run)
            val d = run.tree.density
            val debug = run.tree.byId(TestIds.DEBUG_BOX)
            var texts = 0
            for (node in run.tree.nodes()) {
                if (A11y.hiddenWithAncestors(node)) continue
                val layout = fonts.textLayoutOf(node) ?: continue
                // The debug box's lines give way (VIEW-11): they do not count.
                if (debug.any { it.contains(node) }) continue
                texts++
                val text = Node.normalize(layout.layoutInput.text.text)
                for (line in 0 until layout.lineCount) {
                    if (layout.isLineEllipsized(line)) fail("the text `$text` is truncated: its line ${line + 1} ends with an ellipsis")
                }
                val shown = layout.getLineEnd(layout.lineCount - 1)
                if (shown < layout.layoutInput.text.length && text.isNotEmpty()) {
                    fail(
                        "the text `$text` is cut off: only its first $shown of ${layout.layoutInput.text.length} characters are laid out, in ${layout.lineCount} line(s)"
                    )
                }
                val needs = linesBox(layout)
                if (needs.right > layout.size.width + EPS * d || needs.bottom > layout.size.height + EPS * d || needs.left < -EPS * d ||
                    needs.top < -EPS * d
                ) {
                    fail(
                        "the text `$text` is cut off: its lines need ${size(
                            needs.width / d,
                            needs.height / d
                        )} and its box is ${size(layout.size.width / d, layout.size.height / d)}"
                    )
                }
                val full = node.boundsPx
                val visible = node.visiblePx
                val cut = visible.width < full.width - EPS * d || visible.height < full.height - EPS * d
                if (cut && !insideScroller(node)) {
                    fail(
                        "the text `$text` is cut off: ${Boxes.describe(
                            Boxes(run).toPt(visible)
                        )} of its box ${Boxes.describe(Boxes(run).toPt(full))} is visible"
                    )
                }
            }
            if (texts == 0) fail("no text is on the screen")
        }

        // 133 `the content of {target} does( not) scroll`: its content is taller than its visible part, or fits.
        r.step(133) {
            val target = param<Target>(0)
            val not = opt(0)
            val (node, _) = Boxes(run).shown(target)
            val (taller, how) = contentTaller(this, node)
            if (taller == not) fail(if (not) "the content of $target does not fit: $how" else "the content of $target fits: $how")
        }

        // 250 `{target} can/cannot be scrolled`: the platform's scroll action on it, or on an element
        // in it, moves its content: it has one with room to scroll.
        r.step(250) {
            val target = param<Target>(0)
            val can = alt(0) == "can"
            val (node, _) = Boxes(run).shown(target)
            val scroller = node.withDescendants().firstOrNull { n ->
                n.has(SemanticsActions.ScrollBy) &&
                    (
                        room(n.state(SemanticsProperties.VerticalScrollAxisRange)) ||
                            room(n.state(SemanticsProperties.HorizontalScrollAxisRange))
                        )
            }
            if (can && scroller == null) {
                val idle = node.withDescendants().firstOrNull { it.has(SemanticsActions.ScrollBy) }
                fail(
                    if (idle !=
                        null
                    ) {
                        "$target cannot be scrolled: its scrolling element has no room to scroll (its content fits)"
                    } else {
                        "$target cannot be scrolled: neither it nor an element in it scrolls"
                    }
                )
            }
            if (!can && scroller != null) {
                fail(
                    "$target can be scrolled: ${if (scroller === node) "it" else "$scroller in it"} scrolls by ${Boxes.pt(
                        maxOf(scroller) / run.tree.density
                    )}"
                )
            }
        }

        // 134 `{target} is scrolled by {n} pt( {tolerance})`: the vertical scroll offset from the top.
        r.step(134) {
            val target = param<Target>(0)
            val n = param<Double>(1).toFloat()
            val tol = if (has(2)) ptTolerance(this, param(2)) else EPS
            val (node, _) = Boxes(run).shown(target)
            val scroller = node.withDescendants().firstOrNull { it.has(SemanticsProperties.VerticalScrollAxisRange) }
                ?: fail("$target does not scroll: neither it nor an element in it has a vertical scroll position")
            val range = scroller.state(SemanticsProperties.VerticalScrollAxisRange)!!
            val offset = run.device.main.run { range.value() } / run.tree.density
            if (abs(offset - n) > tol) fail("$target is scrolled by ${Boxes.pt(offset)}, expected ${Boxes.pt(n)} within ±${num(tol)} pt")
        }

        // 135 `the pixel at {point} is {colour}( {tolerance})`: exact unless a tolerance is given.
        r.step(135) {
            val point = param<PointSpec>(0)
            val colour = param<Int>(1)
            val tol = if (has(2)) channelTolerance(this, param(2)) else 0
            val pixels = Pixels(run)
            val p = Gestures(run).point(point)
            val (x, y) = pixels.pixelOf(p)
            val actual = pixels.colourAt(x, y)
            if (!Colours.within(actual, colour, tol)) {
                fail(
                    String.format(
                        Locale.ROOT,
                        "the pixel at (%.1f, %.1f) pt is %s, expected %s",
                        p.x / run.tree.density,
                        p.y / run.tree.density,
                        Colours.hex(actual),
                        Colours.hex(colour)
                    ) +
                        (if (tol > 0) " within ±$tol per channel" else "")
                )
            }
        }

        // 136 `the background/foreground of {target} is {colour}`: as the row reads them (`Ink`).
        r.step(136) {
            val target = param<Target>(0)
            val colour = param<Int>(1)
            val (node, _) = Boxes(run).shown(target)
            val ink = Pixels(run).ink(node)
            when (alt(0)) {
                "background" -> if (ink.background !=
                    colour
                ) {
                    fail("the background of $target is ${Colours.hex(ink.background)}, expected ${Colours.hex(colour)}")
                }

                "foreground" -> {
                    val fg = ink.foreground
                        ?: fail(
                            "$target has no foreground: all of its ${ink.pixels} pixels are within 8 of its background ${Colours.hex(
                                ink.background
                            )}"
                        )
                    if (!Colours.within(
                            fg,
                            colour,
                            8
                        )
                    ) {
                        fail("the foreground of $target is ${Colours.hex(fg)}, expected ${Colours.hex(colour)} within ±8 per channel")
                    }
                }

                else -> fail("the step names neither background nor foreground")
            }
        }

        // 137 `the contrast of the foreground of {target} against its background is at least {n}:1`.
        r.step(137) {
            val target = param<Target>(0)
            val n = param<Double>(1)
            val (node, _) = Boxes(run).shown(target)
            val ink = Pixels(run).ink(node)
            val fg =
                ink.foreground
                    ?: fail("$target has no foreground: all of its pixels are within 8 of its background ${Colours.hex(ink.background)}")
            val ratio = Contrast.ratio(fg, ink.background)
            if (ratio < n) {
                fail(
                    String.format(
                        Locale.ROOT,
                        "the contrast of $target's foreground %s against its background %s is %.2f:1, expected at least %s:1",
                        Colours.hex(fg),
                        Colours.hex(ink.background),
                        ratio,
                        num(n.toFloat())
                    )
                )
            }
        }

        // 138 `the text of {target} is set in {text}( at least {n} pt)` (`ui/Fonts.kt`).
        r.step(138) {
            val target = param<Target>(0)
            val family = param<String>(1)
            val min = if (has(2)) param<Double>(2) else null
            val (node, _) = Boxes(run).shown(target)
            Fonts(run).checkTypeface(node, family, min)
        }

        // 139 `{target} shows the symbol {text}`: the exposed symbol name (10.3), and the icon's
        // pixels are that symbol's (`ui/Symbols.kt`).
        r.step(139) {
            val target = param<Target>(0)
            val name = param<String>(1)
            val (node, _) = Boxes(run).shown(target)
            val symbols = Symbols(run)
            val exposing = symbols.exposing(node)
            if (exposing.isEmpty()) {
                fail(
                    "$target exposes no symbol (neither it nor an element in it has the state `symbol`), expected $name"
                )
            }
            val icon = exposing.firstOrNull { it.state(SunshineSemantics.Symbol) == name }
                ?: fail(
                    "$target shows the symbol ${exposing.joinToString(", ") {
                        it.state(SunshineSemantics.Symbol).orEmpty()
                    }}, expected $name"
                )
            val match = symbols.match(icon, name)
            if (!match.shows) {
                fail(
                    "$target exposes the symbol $name but its pixels are not that symbol's: ${match.describe()}, expected at least ${Symbols.MIN_CORRELATION} and more than any other"
                )
            }
        }

        // 140 `{target} shows a focus indicator`: it has the keyboard focus, and its pixels or those
        // within 8 pt around it differ from the same pixels without the focus.
        r.step(140) {
            val target = param<Target>(0)
            val (node, _) = Boxes(run).shown(target)
            val focused = node.withDescendants().firstOrNull { it.state(SemanticsProperties.Focused) == true }
                ?: fail("$target does not have the keyboard focus")
            focusShows(this, target, node, focused)
        }

        // 226 `{target} has the bounds noted as {label}( {tolerance})`: each edge within ±0.5 pt or the tolerance.
        r.step(226) {
            val target = param<Target>(0)
            val label = param<String>(1)
            val tol = if (has(2)) ptTolerance(this, param(2)) else EPS
            val noted = Notes(run).bounds(label)
            val (_, b) = Boxes(run).shown(target)
            val worst = maxOf(abs(b.left - noted.left), abs(b.top - noted.top), abs(b.right - noted.right), abs(b.bottom - noted.bottom))
            if (worst >
                tol
            ) {
                fail(
                    "$target's bounds are ${Boxes.describe(
                        b
                    )}, expected those noted as `$label`, ${Boxes.describe(noted)}, each edge within ±${num(tol)} pt"
                )
            }
        }

        // 227 `{target} is {n} pt wide/tall or more/less`.
        r.step(227) {
            val target = param<Target>(0)
            val n = param<Double>(1).toFloat()
            val dimension = alt(0) ?: fail("the step names neither wide nor tall")
            val more = alt(1) == "more"
            val (_, b) = Boxes(run).shown(target)
            val actual = if (dimension == "wide") b.width else b.height
            val ok = if (more) actual >= n - EPS else actual <= n + EPS
            if (!ok) fail("$target is ${Boxes.pt(actual)} $dimension, expected ${Boxes.pt(n)} or ${if (more) "more" else "less"}")
        }

        // 228 `{target} and {target} are equally wide/tall`.
        r.step(228) {
            val a = param<Target>(0)
            val b = param<Target>(1)
            val dimension = alt(0) ?: fail("the step names neither wide nor tall")
            val boxes = Boxes(run)
            val (_, ba) = boxes.shown(a)
            val (_, bb) = boxes.shown(b)
            val va = if (dimension == "wide") ba.width else ba.height
            val vb = if (dimension == "wide") bb.width else bb.height
            if (abs(va - vb) > EPS) fail("$a is ${Boxes.pt(va)} $dimension and $b ${Boxes.pt(vb)}, expected equal within ±0.5 pt")
        }

        // 229 `the touch targets of {target-list} do not overlap`.
        r.step(229) {
            val targets = param<List<Target>>(0)
            val boxes = Boxes(run)
            val touches = targets.map { t -> t to boxes.touch(present(this, t)) }
            for (i in touches.indices) {
                for (j in i + 1 until touches.size) {
                    val (a, ta) = touches[i]
                    val (b, tb) = touches[j]
                    if (Boxes.overlap(ta, tb)) fail("the touch targets of $a ${Boxes.describe(ta)} and $b ${Boxes.describe(tb)} overlap")
                }
            }
        }

        // 230 `the hatching around {point} is {colour}( {tolerance}) on {colour}` (`Hatching`).
        r.step(230) {
            val point = param<PointSpec>(0)
            val stripes = param<Int>(1)
            val tol = if (has(2)) channelTolerance(this, param(2)) else null
            val ground = param<Int>(3)
            val pixels = Pixels(run)
            val shot = pixels.shot()
            val area = pixels.hatchArea(Gestures(run).point(point), shot)
            val (why, reading) = Hatching.check(area.pixels, stripes, ground, tol, run.tree.density)
            if (why != null) {
                val seen =
                    reading?.let { String.format(Locale.ROOT, " (best direction %d°, %.0f %% agree)", it.angleDeg, it.coherence * 100) }
                        ?: ""
                fail("the hatching around the point in ${area.element} is not ${Colours.hex(stripes)} on ${Colours.hex(ground)}: $why$seen")
            }
        }

        // 232 `the bundled typeface {text} has a glyph for every character of {text}` (the font files' cmaps).
        r.step(232) {
            Fonts(run).checkGlyphs(param(0), param(1))
        }

        // 233 `every icon on the screen is a {text} symbol`: every node that exposes `symbol` or
        // `symbol-set` exposes both, the set named, a name that the set has, and draws that symbol.
        r.step(233) {
            val set = param<String>(0)
            val symbols = Symbols(run)
            val icons = run.tree.nodes().filter {
                (it.has(SunshineSemantics.Symbol) || it.has(SunshineSemantics.SymbolSet)) &&
                    !A11y.hiddenWithAncestors(it)
            }
            if (icons.isEmpty()) fail("no icon is on the screen: no element exposes `symbol` or `symbol-set`")
            val shot = Pixels(run).shot()
            for (icon in icons) {
                val name =
                    icon.state(SunshineSemantics.Symbol)
                        ?: fail("the icon $icon exposes the set ${icon.state(SunshineSemantics.SymbolSet)} but no symbol")
                val exposedSet =
                    icon.state(SunshineSemantics.SymbolSet) ?: fail("the icon $icon ($name) exposes no symbol set, expected $set")
                if (exposedSet != set) fail("the icon $icon ($name) is a symbol of $exposedSet, expected $set")
                if (set != Symbols.SET) fail("the harness knows the symbols of ${Symbols.SET} only, not of $set")
                if (name !in Symbols.NAMES) fail("the icon $icon exposes $name, which $set has no symbol of")
                if (name in Symbols.OUTLINES) {
                    val match = symbols.match(icon, name, shot)
                    if (!match.shows) fail("the icon $icon exposes $name but its pixels are not that symbol's: ${match.describe()}")
                } else if (!symbols.drawsSomething(icon, shot)) {
                    fail("the icon $icon ($name) draws nothing")
                }
            }
        }
    }

    // --- Helpers ----------------------------------------------------------------------------------

    /** The box of [layout]'s lines, in px from the layout's top left. */
    private fun linesBox(layout: TextLayoutResult): Rect {
        var box: Rect? = null
        for (i in 0 until layout.lineCount) {
            val line = Rect(layout.getLineLeft(i), layout.getLineTop(i), layout.getLineRight(i), layout.getLineBottom(i))
            box =
                box?.let { Rect(min(it.left, line.left), min(it.top, line.top), max(it.right, line.right), max(it.bottom, line.bottom)) }
                    ?: line
        }
        return box ?: Rect.Zero
    }

    private fun edgeOf(r: Rect, edge: String): Float = when (edge) {
        "left" -> r.left
        "right" -> r.right
        "top" -> r.top
        "bottom" -> r.bottom
        else -> throw IllegalArgumentException("no edge $edge")
    }

    /** The one element of [target], not hidden; it may lie outside the screen (scrolled out of view). */
    private fun present(c: StepContext, target: Target): Node {
        val node = c.run.find.oneOrNull(target) ?: c.fail("$target is not on the screen")
        if (A11y.hiddenWithAncestors(node)) c.fail("$target is hidden, so it has no touch target")
        return node
    }

    /** A tolerance in pt (`(±{n} pt)`). */
    private fun ptTolerance(c: StepContext, t: Tolerance): Float {
        if (t.unit != "pt") c.fail("a size is compared within a tolerance in pt, not (±${t.value} ${t.unit})")
        return t.value.toFloat()
    }

    /** A tolerance of colours (`(±{n} per channel)`). */
    private fun channelTolerance(c: StepContext, t: Tolerance): Int {
        if (t.unit != "per channel") c.fail("a colour is compared within a tolerance per channel, not (±${t.value} ${t.unit})")
        return t.value.toInt()
    }

    private fun size(w: Float, h: Float) = String.format(Locale.ROOT, "%.1f × %.1f pt", w, h)

    private fun num(v: Float): String = if (v == v.toLong().toFloat()) v.toLong().toString() else String.format(Locale.ROOT, "%.1f", v)

    private fun room(range: ScrollAxisRange?): Boolean = range != null && range.maxValue() > 0f

    private fun maxOf(n: Node): Float = max(
        n.state(SemanticsProperties.VerticalScrollAxisRange)?.maxValue?.invoke() ?: 0f,
        n.state(SemanticsProperties.HorizontalScrollAxisRange)?.maxValue?.invoke() ?: 0f
    )

    /** Whether a scrolling element around [node] clips it. */
    private fun insideScroller(node: Node): Boolean {
        var p = node.ui.parent
        while (p != null) {
            if (p.has(SemanticsActions.ScrollBy)) return true
            p = p.parent
        }
        return false
    }

    /** The touchable elements inside [panel] (each by itself, the outermost ones). */
    private fun touchersIn(panel: Node): List<Node> {
        val inside = panel.withDescendants().drop(1).filter {
            !A11y.hiddenWithAncestors(it) && (it.has(SemanticsActions.OnClick) || it.has(SemanticsActions.SetProgress))
        }
        return inside.filter { i -> inside.none { o -> o !== i && o.contains(i) && o.semanticsId != i.semanticsId } }
    }

    /**
     * Step 133's reading: the content is taller than its visible part when the target, or the one
     * element in it that scrolls vertically, has room to scroll, or else when the boxes of the
     * elements inside it reach more than 0.5 pt beyond its visible bounds (content that is cut off).
     */
    private fun contentTaller(c: StepContext, node: Node): Pair<Boolean, String> {
        val d = c.run.tree.density
        val scroller = node.withDescendants().firstOrNull { it.has(SemanticsProperties.VerticalScrollAxisRange) }
        if (scroller != null) {
            val max = scroller.state(SemanticsProperties.VerticalScrollAxisRange)!!.maxValue() / d
            return (max > 0f) to (if (max > 0f) "it scrolls by up to ${Boxes.pt(max)}" else "its scrolling element has no room to scroll")
        }
        val visible = node.visiblePx
        var bottom = visible.bottom
        var top = visible.top
        for (n in node.withDescendants().drop(1)) {
            if (A11y.hiddenWithAncestors(n)) continue
            bottom = max(bottom, n.boundsPx.bottom)
            top = min(top, n.boundsPx.top)
        }
        val beyond = (bottom - visible.bottom + visible.top - top) / d
        return (beyond > EPS) to
            (
                if (beyond >
                    EPS
                ) {
                    "its content reaches ${Boxes.pt(beyond)} beyond its visible part"
                } else {
                    "its content lies within its visible part"
                }
                )
    }

    /**
     * Step 140: the pixels of the target's box grown by 8 pt, with the focus and without it. The
     * focus is cleared for one frame (the platform's `clearFocus` on the focused view) and given
     * back with the semantics' `RequestFocus`, so that the step leaves the app as it found it.
     */
    private fun focusShows(c: StepContext, target: Target, node: Node, focused: Node) {
        val run = c.run
        val pixels = Pixels(run)
        val d = run.tree.density
        val area = Pixels.grow(node.visiblePx, 8 * d)
        val with = pixels.shot()
        val box = pixels.onScreen(area, with) ?: c.fail("$target shows no pixel on the screen")
        val before = with.pixels(box)
        val activity = run.device.process.activity ?: c.fail("the app has no window: it is not running")
        run.device.main.run {
            val view: View? = activity.window.decorView.findFocus()
            view?.clearFocus()
        }
        run.waitIdle()
        val stillFocused = run.tree.nodes().any { it.semanticsId == focused.semanticsId && it.state(SemanticsProperties.Focused) == true }
        val without = pixels.shot().pixels(box)
        val request = run.tree.nodes().firstOrNull {
            it.semanticsId == focused.semanticsId
        }?.sn?.config?.getOrNull(SemanticsActions.RequestFocus)?.action
        run.device.main.run { request?.invoke() }
        run.waitIdle()
        if (stillFocused) c.fail("$target's focus could not be cleared to compare its pixels without it")
        val changed = before.indices.count { before[it] != without[it] }
        if (changed ==
            0
        ) {
            c.fail(
                "$target has the focus, but no pixel of it or within 8 pt around it differs from the same pixels without the focus: the focus is not visible"
            )
        }
    }
}
