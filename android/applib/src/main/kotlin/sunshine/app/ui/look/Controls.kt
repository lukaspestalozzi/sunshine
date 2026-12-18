package sunshine.app.ui.look

import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.toggleable
import androidx.compose.material3.RadioButton
import androidx.compose.material3.RadioButtonDefaults
import androidx.compose.material3.Slider
import androidx.compose.material3.SliderDefaults
import androidx.compose.material3.SliderState
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.unit.DpSize
import androidx.compose.ui.unit.dp

// Switches, sliders and choices (design D8 3: Material 3's, in the colours of LOOK-1): what is on
// or selected is Sun with an Ink edge or Ink beside it, the rest Ink on Paper. Each row is one
// target of at least 48 dp (LOOK-5) whose visible text is its label and its value (STEPS 10.1),
// and grows with its text at a large font scale (LOOK-5).

/** Material's switch: on, a Sun track with an Ink thumb; off, an Ink edge and thumb on Paper. */
@Composable
fun SunSwitch(on: Boolean, onChange: ((Boolean) -> Unit)?, modifier: Modifier = Modifier, enabled: Boolean = true) {
    Switch(
        checked = on,
        onCheckedChange = onChange,
        modifier = modifier,
        enabled = enabled,
        colors = SwitchDefaults.colors(
            checkedThumbColor = Palette.Ink,
            checkedTrackColor = Palette.Sun,
            checkedBorderColor = Palette.Ink,
            checkedIconColor = Palette.Sun,
            uncheckedThumbColor = Palette.Ink,
            uncheckedTrackColor = Palette.Paper,
            uncheckedBorderColor = Palette.Ink,
            disabledCheckedThumbColor = Palette.Disabled,
            disabledCheckedTrackColor = Palette.Paper,
            disabledCheckedBorderColor = Palette.Disabled,
            disabledUncheckedThumbColor = Palette.Disabled,
            disabledUncheckedTrackColor = Palette.Paper,
            disabledUncheckedBorderColor = Palette.Disabled
        )
    )
}

/**
 * A setting that is on or off: its [label] (and a [note] under it, Slate) and a [SunSwitch], the
 * whole row one switch to touch and to the screen reader.
 */
@Composable
fun SwitchRow(label: String, on: Boolean, onChange: (Boolean) -> Unit, modifier: Modifier = Modifier, note: String? = null) {
    Row(
        modifier
            .fillMaxWidth()
            .heightIn(min = MinTouch)
            .toggleable(value = on, role = Role.Switch, onValueChange = onChange)
            .padding(vertical = 4.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(16.dp)
    ) {
        Column(Modifier.weight(1f)) {
            Text(label, style = TypeScale.bodyLarge)
            if (note != null) Text(note, style = TypeScale.bodyMedium, color = Palette.Slate)
        }
        SunSwitch(on, onChange = null)
    }
}

/**
 * Material's slider over [steps] values from [range]: the part up to the thumb Sun, the thumb and
 * the ticks Ink, the rest Ink at 24 %. [onChange] follows the finger; [onDone] comes when it lifts.
 * Its thumb is 48 dp high, so that the slider itself is a target of 48 dp (LOOK-5; Material's
 * thumb of 44 dp leaves it 44 dp high). [interactionSource] receives its presses and drags.
 */
@Composable
fun SunSlider(
    value: Float,
    onChange: (Float) -> Unit,
    modifier: Modifier = Modifier,
    range: ClosedFloatingPointRange<Float> = 0f..1f,
    steps: Int = 0,
    onDone: (() -> Unit)? = null,
    enabled: Boolean = true,
    interactionSource: MutableInteractionSource = remember { MutableInteractionSource() }
) {
    // The caller owns the value: the state follows it on every composition, and a drag only
    // reports the new value through [onChange] (as Material's own value overload does).
    val state = remember(steps, range) { SliderState(value, steps, range) }
    state.value = value
    val interaction = interactionSource
    val colors = SliderDefaults.colors(
        thumbColor = Palette.Ink,
        activeTrackColor = Palette.Sun,
        activeTickColor = Palette.Ink,
        inactiveTrackColor = Palette.Ink.copy(alpha = 0.24f),
        inactiveTickColor = Palette.Ink,
        disabledThumbColor = Palette.Disabled,
        disabledActiveTrackColor = Palette.Disabled,
        disabledInactiveTrackColor = Palette.Line
    )
    Slider(
        state = state,
        onValueChange = onChange,
        modifier = modifier.heightIn(min = MinTouch),
        enabled = enabled,
        onValueChangeFinished = onDone,
        colors = colors,
        interactionSource = interaction,
        thumb = {
            SliderDefaults.Thumb(interactionSource = interaction, colors = colors, enabled = enabled, thumbSize = DpSize(4.dp, MinTouch))
        }
    )
}

/**
 * One option of a single choice (a setting's dialog, CFG-1): a radio button and its [label], the
 * whole row one target, selected or not to the screen reader. The caller's [modifier] carries the
 * option's test id.
 */
@Composable
fun ChoiceRow(label: String, selected: Boolean, onSelect: () -> Unit, modifier: Modifier = Modifier) {
    Row(
        modifier
            .fillMaxWidth()
            .heightIn(min = MinTouch)
            .selectable(selected = selected, role = Role.RadioButton, onClick = onSelect)
            .padding(horizontal = 8.dp, vertical = 4.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(16.dp)
    ) {
        RadioButton(
            selected = selected,
            onClick = null,
            colors = RadioButtonDefaults.colors(selectedColor = Palette.Ink, unselectedColor = Palette.Ink)
        )
        Text(label, Modifier.weight(1f), style = TypeScale.bodyLarge)
    }
}
