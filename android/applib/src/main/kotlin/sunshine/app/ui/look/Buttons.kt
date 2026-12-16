package sunshine.app.ui.look

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.ripple
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp

// The buttons of the app (design D8 3: Material 3's, in the colours of LOOK-1). Each is at least
// 48 × 48 dp to touch (LOOK-5), its label in mixed case at the label size (LOOK-2), wrapping to
// more lines at a large font scale rather than being cut. The caller's Modifier carries the
// element's test id.

private val ButtonPadding = PaddingValues(horizontal = 16.dp, vertical = 8.dp)

/** The primary action of a surface: Sun with Ink text (LOOK-1). */
@Composable
fun PrimaryButton(label: String, onClick: () -> Unit, modifier: Modifier = Modifier, enabled: Boolean = true) {
    Button(
        onClick = onClick,
        modifier = modifier.defaultMinSize(minWidth = MinTouch, minHeight = MinTouch),
        enabled = enabled,
        colors = ButtonDefaults.buttonColors(
            containerColor = Palette.Sun,
            contentColor = Palette.Ink,
            disabledContainerColor = Palette.Paper,
            disabledContentColor = Palette.Disabled
        ),
        border = if (enabled) null else BorderStroke(1.dp, Palette.Disabled),
        contentPadding = ButtonPadding
    ) {
        Text(label)
    }
}

/** A secondary action: Ink text with an Ink edge on Paper. */
@Composable
fun SecondaryButton(label: String, onClick: () -> Unit, modifier: Modifier = Modifier, enabled: Boolean = true) {
    OutlinedButton(
        onClick = onClick,
        modifier = modifier.defaultMinSize(minWidth = MinTouch, minHeight = MinTouch),
        enabled = enabled,
        colors = ButtonDefaults.outlinedButtonColors(
            containerColor = Palette.Paper,
            contentColor = Palette.Ink,
            disabledContainerColor = Palette.Paper,
            disabledContentColor = Palette.Disabled
        ),
        border = BorderStroke(1.dp, if (enabled) Palette.Ink else Palette.Disabled),
        contentPadding = ButtonPadding
    ) {
        Text(label)
    }
}

/** An action of a dialog or a card: Ink text without a container (`Cancel`, `OK`, `Got it`). */
@Composable
fun TextAction(label: String, onClick: () -> Unit, modifier: Modifier = Modifier, enabled: Boolean = true) {
    TextAction(label, onClick, modifier, enabled, Palette.Ink)
}

/** A destructive action: Here text without a container (LOOK-1: destructive actions; LOOK-5: at least 5:1 on Paper). */
@Composable
fun DestructiveAction(label: String, onClick: () -> Unit, modifier: Modifier = Modifier, enabled: Boolean = true) {
    TextAction(label, onClick, modifier, enabled, Palette.Here)
}

@Composable
private fun TextAction(label: String, onClick: () -> Unit, modifier: Modifier, enabled: Boolean, colour: Color) {
    TextButton(
        onClick = onClick,
        modifier = modifier.defaultMinSize(minWidth = MinTouch, minHeight = MinTouch),
        enabled = enabled,
        colors = ButtonDefaults.textButtonColors(contentColor = colour, disabledContentColor = Palette.Disabled),
        contentPadding = ButtonPadding
    ) {
        Text(label)
    }
}

/**
 * A control without visible text (LOOK-5): a round button of [size] (at least 48 dp) showing
 * [symbol] in Ink on Paper, with the fixed accessible [name] (`Settings`, `Back`, `Clear`, ...).
 * [floating] gives it the shadow of the map's floating elements. The caller's modifier carries
 * its test id and any state that the tests read (STEPS 10.3).
 */
@Composable
fun SymbolButton(
    symbol: Symbol,
    name: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    size: Dp = MinTouch,
    floating: Boolean = false,
    tint: Color = Palette.Ink,
    iconAlpha: Float = 1f,
    fill: Boolean = false,
    enabled: Boolean = true
) {
    val interaction = remember { MutableInteractionSource() }
    Box(
        modifier
            .size(maxOf(size, MinTouch))
            .then(if (floating) Modifier.shadow(Elevation.FLOATING, CircleShape) else Modifier)
            .clip(CircleShape)
            .background(Palette.Paper)
            .clickable(
                interactionSource = interaction,
                indication = ripple(bounded = true),
                enabled = enabled,
                role = Role.Button,
                onClick = onClick
            )
            .semantics { contentDescription = name },
        contentAlignment = Alignment.Center
    ) {
        SymbolIcon(symbol, tint = if (enabled) tint else Palette.Disabled, alpha = iconAlpha, fill = fill)
    }
}

/**
 * A button that shows a symbol beside its label (`Download visible area`): Paper with an Ink edge,
 * or Sun as the primary action.
 */
@Composable
fun SymbolLabelButton(
    symbol: Symbol,
    label: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    primary: Boolean = false,
    enabled: Boolean = true
) {
    val shape = CircleShape
    val container = if (primary && enabled) Palette.Sun else Palette.Paper
    val content = if (enabled) Palette.Ink else Palette.Disabled
    Row(
        modifier
            .defaultMinSize(minWidth = MinTouch, minHeight = MinTouch)
            .clip(shape)
            .background(container)
            .then(if (primary && enabled) Modifier else Modifier.border(1.dp, content, shape))
            .clickable(enabled = enabled, role = Role.Button, onClick = onClick)
            .padding(ButtonPadding),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(8.dp, Alignment.CenterHorizontally)
    ) {
        SymbolIcon(symbol, tint = content, size = 18.dp)
        Text(label, color = content, style = TypeScale.labelLarge)
    }
}

/** The elevations of the app's raised surfaces. */
object Elevation {
    /** The map's floating elements: a shadow that stays within 8 dp of the element (package 13's reading). */
    val FLOATING = 3.dp
}
