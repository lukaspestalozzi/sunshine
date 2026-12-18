package sunshine.harness.stub

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.focusable
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.absoluteOffset
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.requiredHeight
import androidx.compose.foundation.layout.requiredSize
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.wrapContentSize
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.FilterQuality
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.RectangleShape
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.graphics.asAndroidPath
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.clipRect
import androidx.compose.ui.graphics.drawscope.scale
import androidx.compose.ui.graphics.drawscope.translate
import androidx.compose.ui.graphics.nativeCanvas
import androidx.compose.ui.graphics.vector.PathParser
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.Font
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.IntSize
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import java.io.File
import kotlin.math.cos
import kotlin.math.sin
import sunshine.app.testhook.SunshineSemantics
import sunshine.harness.run.JsonObject
import sunshine.harness.ui.Symbols

/**
 * The self-test's stand-in for the app's layout and drawing (package 12, design D6.2): a stage with
 * `"layout": {"items": [...]}` shows this screen in place of the stub's column: a white window,
 * edge to edge, with each item placed at its own place in pt, drawn in the order of the list (the
 * later over the earlier). It draws exactly what the layout and drawing steps (124 to 140, 226 to
 * 233, 250) read, in the primitives that the app will use (text, paths, images scaled with nearest
 * neighbour, alpha over a pattern, the hatching; risk R8), so that their reading back is proven.
 *
 * An item:
 *
 * ```json
 * { "id": "<test id>", "x": 10, "y": 40, "w": 100, "h": 50,
 *   "fill": "#RRGGBB", "shape": "rect" | "round" | "circle",
 *   "text": "…", "colour": "#RRGGBB", "font": "hand" | "mono" | "default", "bold": true, "size": 16,
 *   "lines": 1, "ellipsis": true,
 *   "symbol": "<name>", "symbolFill": 1, "symbolSize": 24, "expose": "<name>" | null, "set": "<symbol set>" | null,
 *   "hatch": { "stripes": "#RRGGBB", "ground": "#RRGGBB", "period": 8, "width": 3, "angle": 45, "smooth": false },
 *   "scroll": 600, "scrollTo": 40, "clipped": 600, "contentButton": "<test id>",
 *   "touch": true, "focus": true, "focused": true, "indicator": "#RRGGBB" | null,
 *   "image": "nearest", "path": true, "alpha": 0.6, "pattern": true }
 * ```
 *
 * - `fill` and `shape` draw the item's background (`round`: corners of a quarter of the smaller
 *   side less 1 pt; `circle`: an ellipse).
 * - `text` is drawn in the middle in `font` (the stub's bundled fonts, [FONTS]: Coming Soon and
 *   Cutive Mono, whose name tables name their families as such; or the platform's default, Roboto),
 *   `size` in sp, `bold` in bold; `lines` and `ellipsis` limit it to lines and end it with an
 *   ellipsis.
 * - `symbol` draws that symbol's outline of the harness's (`ui/Symbols.kt`) in `colour`, as a
 *   square of `symbolSize` pt in the middle; the item exposes `expose` (the symbol by default) and
 *   `set` (`Material Symbols Rounded` by default) as `symbol` and `symbol-set` (4.6), each left out
 *   when null.
 * - `hatch` fills the item with stripes `width` pt wide every `period` pt across, at `angle`
 *   degrees from level (counterclockwise), on the ground; `smooth` antialiases their edges.
 * - `scroll` makes the item a scrolling column with content of that height in pt, scrolled to
 *   `scrollTo` pt at the launch; `clipped` gives it content of that height that does not scroll;
 *   `contentButton` adds a button of 24 pt with that test id below the content.
 * - `touch` makes it a button (Compose's `clickable`); `focus` focusable, `focused` focused at the
 *   launch, its focus shown as a 3 pt border in `indicator` (none when null).
 * - `image: "nearest"` draws a 2 × 2 image (red, green / blue, yellow) scaled to the item without
 *   filtering; `path` a diamond touching the middle of each edge in `colour`; `pattern` vertical
 *   stripes 4 pt wide of #326496 and white, with `alpha` drawing black at that opacity over it.
 */
class StubLayout(config: JsonObject) {
    /** One item of the stage. */
    class Item(val o: JsonObject) {
        val id: String? = o.stringOrNull("id")
        val x = num(o, "x")
        val y = num(o, "y")
        val w = num(o, "w")
        val h = num(o, "h")

        fun has(key: String) = o.has(key)

        fun colour(key: String): Color? = o.stringOrNull(key)?.let { Color(0xFF000000 or it.removePrefix("#").toLong(16)) }

        fun number(key: String, default: Float): Float = if (o.has(key)) num(o, key) else default

        fun flag(key: String): Boolean = o.has(key) && o.boolean(key)
    }

    val items: List<Item> = config.objects("items").map { Item(it) }

    /** The screen: every item at its place. */
    @Composable
    fun Screen() {
        Box(Modifier.fillMaxSize().background(Color.White)) {
            for (item in items) ItemView(item)
        }
    }

    @Composable
    private fun ItemView(item: Item) {
        val shape: Shape = when (item.o.stringOrNull("shape")) {
            "round" -> RoundedCornerShape((minOf(item.w, item.h) / 4 - 1).coerceAtLeast(0f).dp)
            "circle" -> CircleShape
            else -> RectangleShape
        }
        var focused by remember { mutableStateOf(false) }
        val requester = remember { FocusRequester() }
        var m = Modifier.absoluteOffset(item.x.dp, item.y.dp).size(item.w.dp, item.h.dp)
        item.id?.let { m = m.testTag(it) }
        if (item.has("symbol")) {
            val name = item.o.string("symbol")
            val exposed = if (item.o.raw("expose") == null &&
                item.o.toMap().containsKey("expose")
            ) {
                null
            } else {
                item.o.stringOrNull("expose") ?: name
            }
            val set = if (item.o.toMap().containsKey("set")) item.o.stringOrNull("set") else Symbols.SET
            m = m.semantics {
                exposed?.let { set(SunshineSemantics.Symbol, it) }
                set?.let { set(SunshineSemantics.SymbolSet, it) }
            }
        }
        if (item.flag("focus")) {
            val indicator = item.colour("indicator")
            m = m.focusRequester(requester).onFocusChanged { focused = it.isFocused }.focusable()
            if (indicator != null && focused) m = m.border(3.dp, indicator)
        }
        if (item.flag("touch")) m = m.clickable { }
        item.colour("fill")?.let { m = m.clip(shape).background(it, shape) }
        item.o.takeIf { it.has("hatch") }?.obj("hatch")?.let { h -> m = m.clip(shape).drawBehind { hatch(h) } }
        if (item.flag("focused")) LaunchedEffect(Unit) { requester.requestFocus() }
        Box(m) {
            when {
                item.has("scroll") || item.has("clipped") -> Scrolling(item)

                item.has("text") -> TextOf(item, Modifier.align(Alignment.Center))

                item.has("symbol") -> SymbolOf(item, Modifier.align(Alignment.Center))

                item.has("image") -> Canvas(Modifier.matchParentSize()) {
                    drawImage(
                        QUADRANTS,
                        IntOffset.Zero,
                        IntSize(2, 2),
                        IntOffset.Zero,
                        IntSize(size.width.toInt(), size.height.toInt()),
                        filterQuality = FilterQuality.None
                    )
                }

                item.flag("path") -> {
                    val colour = item.colour("colour") ?: Color.Black
                    Canvas(Modifier.matchParentSize()) {
                        val p = Path().apply {
                            moveTo(size.width / 2, 0f)
                            lineTo(size.width, size.height / 2)
                            lineTo(size.width / 2, size.height)
                            lineTo(0f, size.height / 2)
                            close()
                        }
                        drawPath(p, colour)
                    }
                }

                item.flag("pattern") -> {
                    Canvas(Modifier.matchParentSize()) {
                        val stripe = 4.dp.toPx()
                        var x = 0f
                        var i = 0
                        while (x < size.width) {
                            drawRect(if (i % 2 == 0) Color(0xFF326496) else Color.White, Offset(x, 0f), Size(stripe, size.height))
                            x += stripe
                            i++
                        }
                    }
                    if (item.has("alpha")) Box(Modifier.matchParentSize().background(Color.Black.copy(alpha = item.number("alpha", 1f))))
                }
            }
        }
    }

    @Composable
    private fun Scrolling(item: Item) {
        val state = rememberScrollState()
        val scrolls = item.has("scroll")
        val content = if (scrolls) item.number("scroll", 0f) else item.number("clipped", 0f)
        val m = if (scrolls) Modifier.fillMaxSize().verticalScroll(state) else Modifier.fillMaxSize().clipToBounds()
        Column(m) {
            // The content's test id inside its required height, so that its node has the content's size.
            val sized = Modifier.fillMaxWidth().requiredHeight(content.dp)
            Box((item.id?.let { sized.testTag("$it-content") } ?: sized).wrapContentSize(Alignment.TopStart, unbounded = true)) {
                if (item.has("text")) TextOf(item, Modifier)
            }
            // A button of 24 pt at the content's end, out of view until scrolled to.
            item.o.stringOrNull("contentButton")?.let { id ->
                Box(Modifier.testTag(id).requiredSize(24.dp).background(Color(0xFF3A6496)).clickable { })
            }
        }
        if (scrolls && item.has("scrollTo")) {
            val px = with(androidx.compose.ui.platform.LocalDensity.current) { item.number("scrollTo", 0f).dp.roundToPx() }
            LaunchedEffect(Unit) { state.scrollTo(px) }
        }
    }

    @Composable
    private fun TextOf(item: Item, modifier: Modifier) {
        Text(
            item.o.string("text"),
            modifier,
            color = item.colour("colour") ?: Color.Black,
            fontSize = item.number("size", 16f).sp,
            fontFamily = family(item.o.stringOrNull("font")),
            fontWeight = if (item.flag("bold")) FontWeight.Bold else null,
            maxLines = if (item.has("lines")) item.o.int("lines") else Int.MAX_VALUE,
            softWrap = !item.has("lines") || item.o.int("lines") > 1,
            overflow = if (item.flag("ellipsis")) TextOverflow.Ellipsis else TextOverflow.Clip
        )
    }

    @Composable
    private fun SymbolOf(item: Item, modifier: Modifier) {
        val name = item.o.string("symbol")
        val fill = if (item.has("symbolFill")) "fill${item.o.int("symbolFill")}" else "fill0"
        val data = Symbols.OUTLINES[name]?.get(fill) ?: throw IllegalArgumentException("the harness holds no outline of $name $fill")
        val path = remember(data) { PathParser().parsePathString(data).toPath() }
        val colour = item.colour("colour") ?: Color.Black
        Canvas(modifier.size(item.number("symbolSize", 24f).dp)) {
            scale(size.width / 960f, size.height / 960f, pivot = Offset.Zero) {
                translate(0f, 960f) { drawPath(path, colour) }
            }
        }
    }

    /** Stripes on the ground over the whole item, as the item's `hatch` says. */
    private fun DrawScope.hatch(h: JsonObject) {
        val stripes = Color(0xFF000000 or h.string("stripes").removePrefix("#").toLong(16))
        val ground = Color(0xFF000000 or h.string("ground").removePrefix("#").toLong(16))
        val period = num(h, "period").dp.toPx()
        val width = num(h, "width").dp.toPx()
        val angle = Math.toRadians(num(h, "angle").toDouble())
        val smooth = h.has("smooth") && h.boolean("smooth")
        drawRect(ground)
        // The stripes run along (cos a, −sin a) on the screen; they repeat along the normal.
        val dx = cos(angle).toFloat()
        val dy = -sin(angle).toFloat()
        val nx = -dy
        val ny = dx
        val reach = size.width + size.height
        clipRect {
            var k = -reach
            while (k <= reach) {
                val cx = size.width / 2 + nx * k
                val cy = size.height / 2 + ny * k
                val p = Path().apply {
                    moveTo(cx - dx * reach, cy - dy * reach)
                    lineTo(cx + dx * reach, cy + dy * reach)
                    lineTo(cx + dx * reach + nx * width, cy + dy * reach + ny * width)
                    lineTo(cx - dx * reach + nx * width, cy - dy * reach + ny * width)
                    close()
                }
                if (smooth) {
                    drawPath(p, stripes)
                } else {
                    drawIntoCanvas(p, stripes)
                }
                k += period
            }
        }
    }

    /** Draws [p] without antialiasing. */
    private fun DrawScope.drawIntoCanvas(p: Path, colour: Color) {
        val paint = android.graphics.Paint().apply {
            isAntiAlias = false
            color = android.graphics.Color.argb(255, (colour.red * 255).toInt(), (colour.green * 255).toInt(), (colour.blue * 255).toInt())
        }
        drawContext.canvas.nativeCanvas.drawPath(p.asAndroidPath(), paint)
    }

    companion object {
        /** The font files that the stub ships, from the platform's fonts (Robolectric's own on the JVM). */
        val FONTS = listOf("ComingSoon.ttf", "CutiveMono.ttf")

        /** The folder of the platform's font files: Robolectric's extracted fonts on the JVM, else the system's. */
        fun fontDir(): File {
            val robolectric = System.getProperty("robolectric.nativeruntime.fontdir")?.let { File(it) }
            return when {
                robolectric == null -> File("/system/fonts")
                File(robolectric, FONTS[0]).isFile -> robolectric
                else -> File(robolectric, "fonts")
            }
        }

        fun fontFile(name: String): File = File(fontDir(), name)

        private fun family(name: String?): FontFamily = when (name) {
            "hand" -> FontFamily(Font(fontFile(FONTS[0])))
            "mono" -> FontFamily(Font(fontFile(FONTS[1])))
            else -> FontFamily.Default
        }

        /** A 2 × 2 image: red, green on top; blue, yellow below. */
        private val QUADRANTS: ImageBitmap by lazy {
            val b = android.graphics.Bitmap.createBitmap(2, 2, android.graphics.Bitmap.Config.ARGB_8888)
            b.setPixel(0, 0, 0xFFFF0000.toInt())
            b.setPixel(1, 0, 0xFF00FF00.toInt())
            b.setPixel(0, 1, 0xFF0000FF.toInt())
            b.setPixel(1, 1, 0xFFFFFF00.toInt())
            b.asImageBitmap()
        }

        private fun num(o: JsonObject, key: String): Float =
            (o.raw(key) as? Number)?.toFloat() ?: throw IllegalArgumentException("${o.raw(key)} is no number for $key")
    }
}
