package sunshine.app.ui.look

import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.FiniteAnimationSpec
import androidx.compose.animation.core.snap
import androidx.compose.animation.core.tween
import androidx.compose.runtime.Composable
import androidx.compose.runtime.ReadOnlyComposable
import androidx.compose.runtime.staticCompositionLocalOf

/**
 * The motions of LOOK-4 and the website's decision 6: each answers the user and ends within
 * 300 ms (a fling of the map or the tape within 500 ms); with the platform's "remove animations"
 * each happens at once ([LocalReducedMotion]). Motions run on the UI toolkit's clock (design
 * D4.11); only the location button's waiting pulse runs on `Platform.ambient`.
 */
object Motion {
    /** A move of the camera to a place: tap to centre, a search result, My location. */
    const val PLACE_MS = 300

    /** A zoom step: double tap, `Zoom in`, `Zoom out`. */
    const val ZOOM_STEP_MS = 200

    /** The longest fling of the map or the tape. */
    const val FLING_MAX_MS = 500

    /** A page transition: a page opens over the map or another page, or closes. */
    const val PAGE_MS = 200

    /** Expanding or collapsing the details. */
    const val EXPAND_MS = 200

    /** The longest motion other than a fling and the pulse (LOOK-4). */
    const val MAX_MS = 300

    /** The period of the location button's waiting pulse. */
    const val PULSE_PERIOD_MS = 1200

    /** The dimmed icon that stands for the pulse with reduced motion: its alpha. */
    const val DIMMED_ALPHA = 0.5f

    /** A motion of [durationMs], or none at all with [reduced]. */
    fun <T> spec(durationMs: Int, reduced: Boolean): FiniteAnimationSpec<T> {
        require(durationMs in 0..FLING_MAX_MS) { "a motion of $durationMs ms is longer than LOOK-4 allows" }
        return if (reduced || durationMs == 0) snap() else tween(durationMs, easing = FastOutSlowInEasing)
    }
}

/** Whether the device asks for reduced motion (the platform's "remove animations", LOOK-4). */
val LocalReducedMotion = staticCompositionLocalOf { false }

/** A motion of [durationMs] here, or none with reduced motion (LOOK-4). */
@Composable
@ReadOnlyComposable
fun <T> motion(durationMs: Int): FiniteAnimationSpec<T> = Motion.spec(durationMs, LocalReducedMotion.current)
