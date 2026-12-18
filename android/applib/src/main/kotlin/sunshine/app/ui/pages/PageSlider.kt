package sunshine.app.ui.pages

import androidx.compose.foundation.interaction.DragInteraction
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.input.pointer.PointerEventPass
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.unit.dp
import kotlin.math.roundToInt
import sunshine.app.ui.look.SunSlider

/**
 * A page's slider: the app's Material slider ([SunSlider], design decision 3) over [steps] stops
 * between the ends of [range], as wide as the page's content, whose thumb stays under the finger.
 *
 * Material's slider, once it drags, moves its thumb by the finger's travel past the touch slop, so
 * the thumb lags the finger by the slop; and it lays itself out 10 dp wider on each side than the
 * room it is given, though only that room takes touches. Here its frame clips it to its room, so
 * what it shows is what takes its touches; and while Material drags, the value is the stop that
 * is drawn nearest to the finger, not Material's lagging one. A tap, the keys and the screen
 * reader's actions stay Material's. So a finger that presses where one stop is drawn and moves to
 * where another is drawn sets that stop, the first and the last too (the harness's step 89 drags
 * a slider so: it presses where the thumb is and moves along what the slider shows).
 *
 * [onChange] receives each new value; [onDone] comes when the finger lifts. The [modifier]
 * carries the slider's test id and semantics.
 */
@Composable
internal fun PageSlider(
    value: Float,
    onChange: (Float) -> Unit,
    range: ClosedFloatingPointRange<Float>,
    steps: Int,
    modifier: Modifier = Modifier,
    onDone: (() -> Unit)? = null
) {
    val interaction = remember { MutableInteractionSource() }
    val finger = remember { Finger() }
    val change by rememberUpdatedState(onChange)
    val inset = with(LocalDensity.current) { ThumbInset.toPx() }
    LaunchedEffect(interaction) {
        interaction.interactions.collect {
            when (it) {
                is DragInteraction.Start -> {
                    finger.dragging = true
                    finger.at(inset, range, steps)?.let(change)
                }

                is DragInteraction.Stop, is DragInteraction.Cancel -> finger.dragging = false
            }
        }
    }
    Box(
        Modifier
            .fillMaxWidth()
            .clipToBounds()
            .pointerInput(range, steps, inset) {
                // Before the slider sees an event: where the finger is, and while Material drags,
                // the stop under it.
                awaitPointerEventScope {
                    while (true) {
                        val event = awaitPointerEvent(PointerEventPass.Initial)
                        val pointer = event.changes.firstOrNull() ?: continue
                        finger.x = pointer.position.x
                        finger.width = size.width.toFloat()
                        if (finger.dragging) finger.at(inset, range, steps)?.let(change)
                        if (!pointer.pressed) finger.x = null
                    }
                }
            }
    ) {
        SunSlider(
            value = value,
            onChange = { if (!finger.dragging) change(it) },
            modifier = modifier,
            range = range,
            steps = steps,
            onDone = onDone,
            interactionSource = interaction
        )
    }
}

/**
 * The value at [x] px of a slider [width] px wide over [steps] stops between the ends of
 * [range]: the stop drawn nearest to it. The thumb travels between [inset] px from either end.
 */
internal fun stopAt(x: Float, width: Float, inset: Float, range: ClosedFloatingPointRange<Float>, steps: Int): Float {
    val travel = width - 2 * inset
    val fraction = if (travel > 0f) ((x - inset) / travel).coerceIn(0f, 1f) else 0f
    val intervals = steps + 1
    val stop = (fraction * intervals).roundToInt()
    return range.start + (range.endInclusive - range.start) * stop / intervals
}

/** Where the finger is on a page's slider, while it is down, and whether Material drags. */
private class Finger {
    var x: Float? = null
    var width = 0f
    var dragging = false

    fun at(inset: Float, range: ClosedFloatingPointRange<Float>, steps: Int): Float? = x?.let { stopAt(it, width, inset, range, steps) }
}

/** How far the thumb's centre stays from either end of the slider: half its width of 4 dp. */
private val ThumbInset = 2.dp
