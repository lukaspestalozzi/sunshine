package sunshine.app.ui.map

import androidx.compose.animation.core.Easing
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.animate
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.SideEffect
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.snapshotFlow
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.testTag
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.launch
import sunshine.app.AppGraph
import sunshine.app.platform.Cancellable
import sunshine.app.state.CameraState
import sunshine.app.testhook.TestIds
import sunshine.app.ui.look.LocalReducedMotion
import sunshine.app.ui.look.Palette

/**
 * The map (VIEW-6 to VIEW-8, design D4.11): full screen, edge to edge, north-up and flat. It draws,
 * bottom to top: Fog, the map tiles ([TileLayer]), the overlay, the position dot and its circle,
 * the sun line with its symbol, the crosshair. The packages of the layers fill their own files.
 *
 * - **Gestures** ([mapGestures]) act on `#map`, which takes the touches wherever they reach it
 *   from the window's root; its accessible name is `Map`, with the actions of [mapActions] (LOOK-5).
 * - **Motions** of the camera run on the UI toolkit's clock while the map is shown (design
 *   D4.11), at once with reduced motion (LOOK-4).
 * - **A launch** (VIEW-5): at the map's first showing in an activity that the platform did not
 *   restore, the location button starts idle without a position (STATE-3, POS-4) and the camera
 *   goes to the start view (VIEW-9), before the map's first frame. A return
 *   after the platform ended the app (VIEW-4) finds the map's saved state and is no launch: the
 *   camera that `Saved` restored stays.
 * - With `Start at` `My location`, the app's positions reach the camera, which moves once to the
 *   first fresh one after the launch (VIEW-9).
 * - When the map leaves the screen, the last view is stored (VIEW-9).
 */
@Composable
fun MapView(graph: AppGraph, modifier: Modifier = Modifier) {
    val camera = graph.camera
    val density = LocalDensity.current.density

    // A launch or a return (VIEW-4, VIEW-5): the map's saved state tells them apart.
    val shown = rememberSaveable { booleanArrayOf(false) }
    if (!shown[0]) {
        SideEffect {
            if (!shown[0]) {
                shown[0] = true
                // The location state first: the camera notes the position at the launch (VIEW-9).
                graph.location.launch()
                camera.launch()
            }
        }
    }

    val scope = rememberCoroutineScope()
    val reduced = LocalReducedMotion.current
    DisposableEffect(camera, scope, reduced) {
        val attached = camera.attach(ToolkitMotions(scope, reduced))
        onDispose { attached.cancel() }
    }
    DisposableEffect(camera) { onDispose { camera.leftMap() } }
    LaunchedEffect(camera) {
        snapshotFlow { graph.location.position.value to graph.location.fresh.value }
            .collect { (position, fresh) -> camera.positionChanged(position, fresh) }
    }

    Box(
        modifier
            .fillMaxSize()
            .onSizeChanged { camera.setViewSize(it.width / density.toDouble(), it.height / density.toDouble()) }
            .testTag(TestIds.MAP)
            .mapActions(camera)
            .mapGestures(graph)
            .background(Palette.Fog)
    ) {
        TileLayer(graph, Modifier.fillMaxSize())
        if (graph.overlay.enabled.value) OverlayLayer(graph, Modifier.fillMaxSize())
        if (graph.location.position.value != null) {
            PositionAccuracy(graph, Modifier.align(Alignment.Center))
            PositionDot(graph, Modifier.align(Alignment.Center))
        }
        SunLine(graph, Modifier.align(Alignment.Center))
        Crosshair(graph, Modifier.align(Alignment.Center))
    }
}

/**
 * The camera's motions on the UI toolkit's clock (design D4.11): Compose animations in the map's
 * coroutine scope, whose frames are the toolkit's; at once with reduced motion (LOOK-4).
 */
private class ToolkitMotions(private val scope: CoroutineScope, private val reduced: Boolean) : CameraState.Motions {
    override fun run(durationMs: Int, curve: CameraState.Curve, frame: (Float) -> Unit, done: () -> Unit): Cancellable {
        if (reduced || durationMs <= 0) {
            frame(1f)
            done()
            return Cancellable {}
        }
        val easing = when (curve) {
            CameraState.Curve.STANDARD -> FastOutSlowInEasing
            CameraState.Curve.DECELERATE -> Decelerate
        }
        val job = scope.launch {
            animate(0f, 1f, animationSpec = tween(durationMs, easing = easing)) { value, _ -> frame(value) }
            frame(1f)
            done()
        }
        return Cancellable { job.cancel() }
    }
}

/** A fling's curve: the speed falls evenly from the release's to 0 (a quadratic ease-out). */
private val Decelerate = Easing { u -> 1f - (1f - u) * (1f - u) }
