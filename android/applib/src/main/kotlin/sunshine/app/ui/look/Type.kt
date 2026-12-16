package sunshine.app.ui.look

import androidx.compose.material3.Typography
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.Font
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontStyle
import androidx.compose.ui.text.font.FontVariation
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.TextUnit
import androidx.compose.ui.unit.sp
import sunshine.app.R

/**
 * The bundled typefaces of LOOK-2 (`res/font/`, their licences in `assets/notices/`): Atkinson
 * Hyperlegible Next for every text of the app's own surfaces, with the marks `′` and `″` of Noto
 * Sans added to its file (the website's decision 12), and Atkinson Hyperlegible Mono for the debug
 * box. Both files are variable fonts with a weight axis from 200 to 800; each weight that the app
 * uses is a [Font] of the same file at that point of the axis, so no weight is synthesised.
 */
object Typefaces {
    /** The weights that the app sets: regular text, and labels, titles and headings. */
    val WEIGHTS: List<FontWeight> = listOf(FontWeight.Normal, FontWeight.Medium, FontWeight.SemiBold, FontWeight.Bold)

    /** The family name of [Next] as its file's name table gives it. */
    const val NEXT_NAME = "Atkinson Hyperlegible Next"

    /** The family name of [Mono] as its file's name table gives it (name ID 16). */
    const val MONO_NAME = "Atkinson Hyperlegible Mono"

    /** Atkinson Hyperlegible Next, at each of [WEIGHTS]. */
    val Next: FontFamily = variable(R.font.atkinson_hyperlegible_next)

    /** Atkinson Hyperlegible Mono, at each of [WEIGHTS]. */
    val Mono: FontFamily = variable(R.font.atkinson_hyperlegible_mono)

    private fun variable(resId: Int): FontFamily = FontFamily(
        WEIGHTS.map { weight ->
            Font(
                resId = resId,
                weight = weight,
                style = FontStyle.Normal,
                variationSettings = FontVariation.Settings(FontVariation.weight(weight.weight))
            )
        }
    )
}

/**
 * The type scale (LOOK-2, design D8 9): every size in sp, so that text follows the device's font
 * scale (non-linearly from Android 14 on) while layouts stay in dp. Body text is 16 sp, nothing is
 * below 12 sp, and no style sets capitals. Every Material role has a size, so that no text of the
 * app is laid out without one: a [androidx.compose.material3.Text] takes [Typography.bodyLarge]
 * when it names no style. Line heights leave room for the font's ascent and descent.
 *
 * | Role | Size / line, weight | Use |
 * | --- | --- | --- |
 * | titleLarge | 22 / 28, semibold | the title of a page and of a dialog |
 * | titleMedium | 18 / 24, semibold | a section heading |
 * | titleSmall | 16 / 22, semibold | a card's heading |
 * | bodyLarge, bodyMedium | 16 / 24 | body text: entries, notes, hints, notices, dialog text |
 * | bodySmall | 14 / 20 | a short secondary label (Slate): an entry's value |
 * | labelLarge | 16 / 22, semibold | buttons |
 * | labelMedium | 14 / 20, semibold | chips, small labels |
 * | labelSmall | 12 / 16, semibold | the smallest labels (the tape's hours) |
 */
object TypeScale {
    private fun style(size: Int, line: Int, weight: FontWeight, family: FontFamily = Typefaces.Next): TextStyle = TextStyle(
        fontFamily = family,
        fontWeight = weight,
        fontSize = size.sp,
        lineHeight = line.sp,
        letterSpacing = TextUnit(0f, androidx.compose.ui.unit.TextUnitType.Sp)
    )

    val displayLarge = style(57, 64, FontWeight.Normal)
    val displayMedium = style(45, 52, FontWeight.Normal)
    val displaySmall = style(36, 44, FontWeight.Normal)
    val headlineLarge = style(32, 40, FontWeight.Normal)
    val headlineMedium = style(28, 36, FontWeight.Normal)
    val headlineSmall = style(24, 32, FontWeight.Normal)
    val titleLarge = style(22, 28, FontWeight.SemiBold)
    val titleMedium = style(18, 24, FontWeight.SemiBold)
    val titleSmall = style(16, 22, FontWeight.SemiBold)
    val bodyLarge = style(16, 24, FontWeight.Normal)
    val bodyMedium = style(16, 24, FontWeight.Normal)
    val bodySmall = style(14, 20, FontWeight.Normal)
    val labelLarge = style(16, 22, FontWeight.SemiBold)
    val labelMedium = style(14, 20, FontWeight.SemiBold)
    val labelSmall = style(12, 16, FontWeight.SemiBold)

    /** The debug box (CFG-4): the Mono cut at 14 sp. */
    val mono = style(14, 20, FontWeight.Normal, Typefaces.Mono)

    /** The smallest size that any text of the app has (LOOK-2). */
    const val MIN_SP = 12

    /** The size of body text (LOOK-2). */
    const val BODY_SP = 16
}

/** Material 3's roles in [TypeScale]. */
val SunshineTypography: Typography =
    Typography(
        displayLarge = TypeScale.displayLarge,
        displayMedium = TypeScale.displayMedium,
        displaySmall = TypeScale.displaySmall,
        headlineLarge = TypeScale.headlineLarge,
        headlineMedium = TypeScale.headlineMedium,
        headlineSmall = TypeScale.headlineSmall,
        titleLarge = TypeScale.titleLarge,
        titleMedium = TypeScale.titleMedium,
        titleSmall = TypeScale.titleSmall,
        bodyLarge = TypeScale.bodyLarge,
        bodyMedium = TypeScale.bodyMedium,
        bodySmall = TypeScale.bodySmall,
        labelLarge = TypeScale.labelLarge,
        labelMedium = TypeScale.labelMedium,
        labelSmall = TypeScale.labelSmall
    )

/**
 * The type of the controls that the platform's conventions draw (LOOK-2: "native controls and
 * dialogs keep the platform's own fonts"): Material 3's own scale in the device's font, for the
 * date and clock pickers (design D8 2). Sizes are Material's, the smallest raised to 12 sp.
 */
val NativeTypography: Typography =
    Typography().let { m ->
        m.copy(
            labelSmall = m.labelSmall.copy(fontSize = 12.sp, lineHeight = 16.sp)
        )
    }
