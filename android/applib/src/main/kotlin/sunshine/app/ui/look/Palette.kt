package sunshine.app.ui.look

import androidx.compose.material3.ColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.ui.graphics.Color

/**
 * The colours of LOOK-1. The app has a light appearance only: it does not follow the device's
 * dark mode nor the wallpaper's colours (design D8 3). Each colour carries one meaning and is used
 * only for it; [Line] is Ink at a low alpha for the lines between parts of a surface, which carry
 * no meaning of their own.
 */
object Palette {
    /** Every surface. */
    val Paper = Color(0xFFFFFFFF)

    /** Text and icons. */
    val Ink = Color(0xFF14202B)

    /** Secondary text. */
    val Slate = Color(0xFF4A5866)

    /** The sun; also what is selected and the primary action, always with Ink text or an Ink edge. */
    val Sun = Color(0xFFFFC400)

    /** Terrain shade. */
    val Shade = Color(0xFF3A6496)

    /** Night. */
    val Night = Color(0xFF0E1B2C)

    /** No tile, not computed yet, and the ground of the unknown hatching. */
    val Fog = Color(0xFFE1E6EB)

    /** The stripes of the unknown hatching (LOOK-3). */
    val Hatch = Color(0xFF66717D)

    /** The fresh position; destructive actions. */
    val Here = Color(0xFFD42A20)

    /** An old position. */
    val Stale = Color(0xFF8A949E)

    /** The lines between the parts of a surface: Ink at 12 %. */
    val Line = Ink.copy(alpha = 0.12f)

    /**
     * A control that cannot be used: Ink at 66 %, so that its label keeps the 5:1 on Paper that
     * LOOK-5 asks of disabled labels (Material's 38 % gives 2.3:1).
     */
    val Disabled = Ink.copy(alpha = 0.66f)

    /** The ten colours of LOOK-1 by their names, in the table's order. */
    val named: List<Pair<String, Color>> =
        listOf(
            "Paper" to Paper,
            "Ink" to Ink,
            "Slate" to Slate,
            "Sun" to Sun,
            "Shade" to Shade,
            "Night" to Night,
            "Fog" to Fog,
            "Hatch" to Hatch,
            "Here" to Here,
            "Stale" to Stale
        )
}

/**
 * Material 3's colour roles in the colours of LOOK-1 (design D8 3): surfaces Paper, content Ink,
 * secondary content Slate, the primary and selected roles Sun with Ink on them, errors Here. Every
 * container role is Paper and the tonal tint is off, so that Material's raised surfaces (dialogs,
 * menus, pickers) stay Paper.
 */
val SunshineColors: ColorScheme =
    lightColorScheme(
        primary = Palette.Sun,
        onPrimary = Palette.Ink,
        primaryContainer = Palette.Sun,
        onPrimaryContainer = Palette.Ink,
        inversePrimary = Palette.Sun,
        secondary = Palette.Ink,
        onSecondary = Palette.Paper,
        secondaryContainer = Palette.Sun,
        onSecondaryContainer = Palette.Ink,
        tertiary = Palette.Ink,
        onTertiary = Palette.Paper,
        tertiaryContainer = Palette.Paper,
        onTertiaryContainer = Palette.Ink,
        background = Palette.Paper,
        onBackground = Palette.Ink,
        surface = Palette.Paper,
        onSurface = Palette.Ink,
        surfaceVariant = Palette.Paper,
        onSurfaceVariant = Palette.Slate,
        surfaceTint = Palette.Paper,
        inverseSurface = Palette.Ink,
        inverseOnSurface = Palette.Paper,
        error = Palette.Here,
        onError = Palette.Paper,
        errorContainer = Palette.Paper,
        onErrorContainer = Palette.Here,
        outline = Palette.Ink,
        outlineVariant = Palette.Line,
        scrim = Color.Black,
        surfaceBright = Palette.Paper,
        surfaceContainer = Palette.Paper,
        surfaceContainerHigh = Palette.Paper,
        surfaceContainerHighest = Palette.Paper,
        surfaceContainerLow = Palette.Paper,
        surfaceContainerLowest = Palette.Paper,
        surfaceDim = Palette.Paper
    )
