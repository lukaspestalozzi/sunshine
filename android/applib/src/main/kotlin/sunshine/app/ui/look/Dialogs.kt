package sunshine.app.ui.look

import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.window.DialogProperties

/**
 * One action of a dialog: its [label], its test id [tag] (STEPS 10.2), what it does, and whether it
 * destroys something (in Here, LOOK-1).
 */
class DialogAction(val label: String, val tag: String, val destructive: Boolean = false, val onClick: () -> Unit)

/**
 * A dialog of the app (VIEW-1, design D8 3): Material 3's dialog on Paper with its [title] in the
 * page title's size, its [content] scrolling when it is taller than the window allows (LOOK-5),
 * and its actions at the end: [dismiss] (`Cancel`) before [confirm] (`OK`, `Delete`). [onDismiss]
 * is back and a tap outside. The [modifier] carries the dialog's test id. A dialog never waits for
 * a computation (PRIN-3).
 */
@Composable
fun AppDialog(
    title: String,
    onDismiss: () -> Unit,
    modifier: Modifier = Modifier,
    confirm: DialogAction? = null,
    dismiss: DialogAction? = null,
    content: @Composable ColumnScope.() -> Unit
) {
    AlertDialog(
        onDismissRequest = onDismiss,
        modifier = modifier,
        properties = DialogProperties(),
        containerColor = Palette.Paper,
        titleContentColor = Palette.Ink,
        textContentColor = Palette.Ink,
        title = { Text(title, Modifier.semantics { heading() }, style = TypeScale.titleLarge) },
        text = {
            Column(Modifier.fillMaxWidth().verticalScroll(rememberScrollState()), content = content)
        },
        confirmButton = { confirm?.let { ActionButton(it) } },
        dismissButton = dismiss?.let { { ActionButton(it) } }
    )
}

@Composable
private fun ActionButton(action: DialogAction) {
    val modifier = Modifier.testTag(action.tag)
    if (action.destructive) {
        DestructiveAction(action.label, action.onClick, modifier)
    } else {
        TextAction(action.label, action.onClick, modifier)
    }
}
