package sunshine.app.ui.look

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import sunshine.app.platform.Clock

/**
 * A raised card of the map screen (VIEW-10): Paper with the floating elements' shadow and 12 dp
 * corners, Ink content. The [modifier] carries the element's test id and its place.
 */
@Composable
fun FloatingCard(modifier: Modifier = Modifier, content: @Composable BoxScope.() -> Unit) {
    Box(
        modifier
            .shadow(Elevation.FLOATING, SunshineShapes.medium)
            .clip(SunshineShapes.medium)
            .background(Palette.Paper),
        content = content
    )
}

/**
 * A short notice of the app (VIEW-1, STATE-2, POS-3): its [text] on a [FloatingCard], with an
 * optional [action] beside it (`Settings`, ...). It is a polite live region, so that the screen
 * reader announces it without moving the focus (LOOK-5). The app's own composable, not Material's
 * snackbar (design D4.11): how long it shows is decided by its owner, on the app's clock
 * ([rememberShownFor]). The [modifier] carries the notice's test id.
 */
@Composable
fun Notice(text: String, modifier: Modifier = Modifier, textModifier: Modifier = Modifier, action: (@Composable () -> Unit)? = null) {
    FloatingCard(modifier.semantics { liveRegion = LiveRegionMode.Polite }) {
        Row(
            Modifier.heightIn(min = MinTouch).padding(start = 16.dp, end = if (action != null) 4.dp else 16.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            Text(text, textModifier.weight(1f, fill = false).padding(vertical = 12.dp), style = TypeScale.bodyLarge)
            action?.invoke()
        }
    }
}

/**
 * Whether something shown at [key] is still shown [durationMs] after it was shown, on the app's
 * clock (S under test, STEPS 5.1): true from the first composition with a new [key] until the
 * timer fires; a key of null is never shown. The timer is cancelled when the caller leaves the
 * composition. A notice of POS-3 is shown with `rememberShownFor(clock, notice, 8_000)`.
 */
@Composable
fun rememberShownFor(clock: Clock, key: Any?, durationMs: Long, label: String = "notice"): Boolean {
    var shown by remember(key) { mutableStateOf(key != null) }
    DisposableEffect(clock, key) {
        val timer = if (key != null && shown) clock.schedule(durationMs, label) { shown = false } else null
        onDispose { timer?.cancel() }
    }
    return shown
}
