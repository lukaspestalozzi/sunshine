package sunshine.app.ui.look

import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.LocalContentColor
import androidx.compose.material3.LocalMinimumInteractiveComponentSize
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Shapes
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.unit.dp

/** The shapes of the app's surfaces: cards and notices 12 dp, dialogs Material's 28 dp. */
val SunshineShapes: Shapes =
    Shapes(
        extraSmall = RoundedCornerShape(4.dp),
        small = RoundedCornerShape(8.dp),
        medium = RoundedCornerShape(12.dp),
        large = RoundedCornerShape(16.dp),
        extraLarge = RoundedCornerShape(28.dp)
    )

/** The smallest touch target of a control (LOOK-5). */
val MinTouch = 48.dp

/**
 * The look of the app's own surfaces: the colours of LOOK-1 ([SunshineColors]), the bundled type
 * ([SunshineTypography]), Ink as the content colour, 48 dp touch targets for Material's controls,
 * and [reducedMotion] for every motion ([LocalReducedMotion]). Every text inside takes a size
 * from the type scale: Material's `Text` without a style is body text.
 */
@Composable
fun SunshineTheme(reducedMotion: Boolean = false, content: @Composable () -> Unit) {
    MaterialTheme(colorScheme = SunshineColors, typography = SunshineTypography, shapes = SunshineShapes) {
        CompositionLocalProvider(
            LocalContentColor provides Palette.Ink,
            LocalMinimumInteractiveComponentSize provides MinTouch,
            LocalReducedMotion provides reducedMotion,
            content = content
        )
    }
}

/**
 * The controls that follow the platform's conventions (LOOK-2, design D8 2): Material 3's date and
 * clock pickers keep Material's type in the device's own font, coloured by LOOK-1.
 */
@Composable
fun NativeLook(content: @Composable () -> Unit) {
    MaterialTheme(colorScheme = SunshineColors, typography = NativeTypography, shapes = SunshineShapes) {
        CompositionLocalProvider(LocalContentColor provides Palette.Ink, content = content)
    }
}
