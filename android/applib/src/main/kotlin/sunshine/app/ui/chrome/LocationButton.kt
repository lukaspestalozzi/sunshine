package sunshine.app.ui.chrome

import androidx.activity.ComponentActivity
import androidx.activity.compose.LocalActivity
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectHorizontalDragGestures
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.ripple
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.FloatState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.dismiss
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.IntOffset
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.roundToInt
import sunshine.app.AppGraph
import sunshine.app.platform.Ambient
import sunshine.app.state.LocationMode
import sunshine.app.testhook.SunshineValues
import sunshine.app.testhook.TestIds
import sunshine.app.testhook.iconState
import sunshine.app.testhook.symbol
import sunshine.app.testhook.symbolSet
import sunshine.app.ui.look.Elevation
import sunshine.app.ui.look.LocalReducedMotion
import sunshine.app.ui.look.MinTouch
import sunshine.app.ui.look.Motion
import sunshine.app.ui.look.Notice
import sunshine.app.ui.look.Palette
import sunshine.app.ui.look.Symbol
import sunshine.app.ui.look.SymbolIcon
import sunshine.app.ui.look.TextAction
import sunshine.core.Camera
import sunshine.core.LatLon

/** The accessible name of the location button (LOOK-5), whatever its state. */
const val LOCATION_BUTTON_NAME = "My location"

/**
 * The location button (POS-1): a floating round button named `My location`, which shows
 * `location_searching` while idle and while waiting, and `my_location` while ready. While it
 * waits its icon pulses on the platform's ambient frames (LOOK-4, design D4.11), which never hold
 * up "idle"; with reduced motion the icon is steady and dimmed instead. It exposes its symbol, the
 * symbol's set and the icon's state (STEPS 10.3). A tap goes to [LocationState.tap]; when the
 * button is ready the map centres on the position at once, at its zoom (POS-1, BUDGET-3).
 *
 * While the button is composed the map screen is shown, and the app follows the device's position
 * ([FollowPositions], POS-5).
 */
@Composable
fun LocationButton(graph: AppGraph, modifier: Modifier = Modifier) {
    FollowPositions(graph)
    val location = graph.location
    val activity = LocalActivity.current as? ComponentActivity
    val mode = location.mode.value
    val reduced = LocalReducedMotion.current
    val waiting = mode == LocationMode.WAITING
    val pulse = rememberPulse(graph.platform.ambient, waiting && !reduced)
    val shown = if (mode == LocationMode.READY) Symbol.MY_LOCATION else Symbol.LOCATION_SEARCHING
    val icon = when {
        !waiting -> SunshineValues.STEADY
        reduced -> SunshineValues.DIMMED
        else -> SunshineValues.PULSING
    }
    val interaction = remember { MutableInteractionSource() }
    Box(
        modifier
            .size(MinTouch)
            .shadow(Elevation.FLOATING, CircleShape)
            .clip(CircleShape)
            .background(Palette.Paper)
            .testTag(TestIds.LOCATION_BUTTON)
            .clickable(interactionSource = interaction, indication = ripple(bounded = true), role = Role.Button) {
                if (activity != null) {
                    location.tap(activity) { p ->
                        graph.camera.moveTo(Camera(LatLon(p.lat, p.lon), graph.camera.camera.value.zoom))
                    }
                }
            }
            .semantics {
                contentDescription = LOCATION_BUTTON_NAME
                symbol = shown.symbolName
                symbolSet = Symbol.SET
                iconState = icon
            },
        contentAlignment = Alignment.Center
    ) {
        val dimmed = waiting && reduced
        SymbolIcon(
            shown,
            Modifier.graphicsLayer { alpha = if (dimmed) Motion.DIMMED_ALPHA else pulse.floatValue }
        )
    }
}

/**
 * The map screen is shown while this is composed: the app receives positions then, and stops when
 * it leaves for a page or the activity ends (POS-5).
 */
@Composable
fun FollowPositions(graph: AppGraph) {
    val location = graph.location
    DisposableEffect(location) {
        location.mapVisible(true)
        onDispose { location.mapVisible(false) }
    }
}

/**
 * The waiting pulse's alpha (LOOK-4): 1 when [on] is false; while it is on, it falls and rises
 * again once in each [Motion.PULSE_PERIOD_MS] on the [ambient]'s frames, starting from 1.
 */
@Composable
private fun rememberPulse(ambient: Ambient, on: Boolean): FloatState {
    val alpha = remember { mutableFloatStateOf(1f) }
    DisposableEffect(ambient, on) {
        alpha.floatValue = 1f
        val frames =
            if (on) {
                var start = -1L
                ambient.frames("location button: waiting pulse") { t ->
                    if (start < 0) start = t
                    alpha.floatValue = pulseAlpha(t - start)
                }
            } else {
                null
            }
        onDispose {
            frames?.cancel()
            alpha.floatValue = 1f
        }
    }
    return alpha
}

/** The pulse's alpha [elapsedNanos] after it started: a cosine between 1 and [PULSE_LOW], 1 at the start. */
internal fun pulseAlpha(elapsedNanos: Long): Float {
    val period = Motion.PULSE_PERIOD_MS * 1_000_000L
    val phase = (elapsedNanos.mod(period)).toDouble() / period
    return (PULSE_LOW + (1.0 - PULSE_LOW) * (0.5 + 0.5 * cos(2 * PI * phase))).toFloat()
}

/** The lowest alpha of the pulse. */
private const val PULSE_LOW = 0.35

/**
 * A location notice (POS-2, POS-3) above the panel, beside the buttons (VIEW-10): one text and
 * its `Settings` action, on a card that blocks nothing and is announced politely (LOOK-5). It is
 * swiped to the side to dismiss it, and the screen reader's dismiss action does the same. How
 * long it stays is [LocationState]'s (8 s on the app's clock, or until the user acts while a
 * screen reader is on). The layout composes it only while a notice is shown; composed without
 * one, it is an empty card.
 */
@Composable
fun LocationNotice(graph: AppGraph, modifier: Modifier = Modifier) {
    val notice = graph.location.notice.value
    var dragged by remember(notice) { mutableFloatStateOf(0f) }
    var width by remember { mutableIntStateOf(0) }
    Notice(
        notice?.text ?: "",
        modifier
            .onSizeChanged { width = it.width }
            .offset { IntOffset(dragged.roundToInt(), 0) }
            .graphicsLayer { alpha = if (width > 0) (1f - abs(dragged) / width).coerceIn(0f, 1f) else 1f }
            .pointerInput(notice) {
                detectHorizontalDragGestures(
                    onDragEnd = {
                        if (abs(dragged) >= width * SWIPE_SHARE) graph.location.dismissNotice() else dragged = 0f
                    },
                    onDragCancel = { dragged = 0f }
                ) { change, amount ->
                    change.consume()
                    dragged += amount
                }
            }
            .testTag(TestIds.LOCATION_NOTICE)
            .semantics {
                dismiss {
                    graph.location.dismissNotice()
                    true
                }
            },
        action = { LocationNoticeAction(graph) }
    )
}

/** How far a notice is swiped, as a share of its width, to dismiss it. */
private const val SWIPE_SHARE = 0.35f

/** The notice's action `Settings` (POS-2): opens the app's page or the location settings of the system, and the notice goes. */
@Composable
fun LocationNoticeAction(graph: AppGraph, modifier: Modifier = Modifier) {
    TextAction("Settings", onClick = { graph.location.noticeAction() }, modifier.testTag(TestIds.LOCATION_NOTICE_ACTION))
}
