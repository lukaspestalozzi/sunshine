package sunshine.app.ui.pages

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp

// The plain frame of the skeleton's pages, shared by the files of this folder until package 18's
// page scaffold and primitives replace it. It carries no test id: each page's elements carry theirs.

/** A full-window page (VIEW-1): a top bar with the back arrow and the title, then the content, scrolling. */
@Composable
internal fun PageFrame(
    modifier: Modifier,
    back: @Composable () -> Unit,
    title: @Composable RowScope.() -> Unit,
    content: @Composable ColumnScope.() -> Unit
) {
    Column(modifier.fillMaxSize().background(Color.White).windowInsetsPadding(WindowInsets.safeDrawing)) {
        Row(Modifier.fillMaxWidth().heightIn(min = 56.dp), verticalAlignment = Alignment.CenterVertically) {
            back()
            title()
        }
        Column(
            Modifier.fillMaxWidth().weight(1f).verticalScroll(rememberScrollState()).padding(horizontal = 16.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp),
            content = content
        )
    }
}

/** A back arrow of 48 dp with the accessible name `Back` (LOOK-5); its modifier carries the page's test id. */
@Composable
internal fun BackArrow(modifier: Modifier, onBack: () -> Unit) {
    Box(
        modifier
            .size(48.dp)
            .clickable(role = Role.Button, onClick = onBack)
            .semantics { contentDescription = "Back" },
        contentAlignment = Alignment.Center
    ) {
        Text("←", Modifier.clearAndSetSemantics {})
    }
}

/** An entry of a page: one element whose visible text is its label and its value (STEPS 10.1). */
@Composable
internal fun Entry(label: String, value: String?, modifier: Modifier, onClick: (() -> Unit)? = null) {
    val clickable = if (onClick != null) Modifier.clickable(role = Role.Button, onClick = onClick) else Modifier
    Column(
        modifier.fillMaxWidth().heightIn(min = 48.dp).then(clickable).padding(vertical = 4.dp),
        verticalArrangement = Arrangement.Center
    ) {
        Text(label)
        if (value != null) Text(value)
    }
}
