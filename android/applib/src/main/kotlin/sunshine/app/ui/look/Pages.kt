package sunshine.app.ui.look

import androidx.compose.foundation.ScrollState
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp

/** The margin between a page's content and the window's sides. */
val PageMargin = 16.dp

/**
 * A full-window page (VIEW-1): Paper over the whole window, edge to edge (design D8 5), with its
 * top bar (the back arrow `Back` and the [title], a heading) and its content kept clear of the
 * system bars, the cutout and the keyboard by the insets. The content scrolls ([scrollState] is
 * saved with the page: VIEW-4) unless [scrolling] is false, where the page scrolls a part of its
 * own. The arrow calls [onBack], as the platform's back does (VIEW-2). [modifier] carries the
 * page's test id, [backModifier] the arrow's, [titleModifier] the title's.
 */
@Composable
fun PageScaffold(
    title: String,
    onBack: () -> Unit,
    modifier: Modifier = Modifier,
    backModifier: Modifier = Modifier,
    titleModifier: Modifier = Modifier,
    scrolling: Boolean = true,
    scrollState: ScrollState = rememberScrollState(),
    content: @Composable ColumnScope.() -> Unit
) {
    Column(modifier.fillMaxSize().background(Palette.Paper).windowInsetsPadding(WindowInsets.safeDrawing)) {
        Row(
            Modifier.fillMaxWidth().heightIn(min = 56.dp).padding(start = 4.dp, end = PageMargin),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(4.dp)
        ) {
            SymbolButton(Symbol.ARROW_BACK, "Back", onBack, backModifier)
            Text(
                title,
                titleModifier.weight(1f).semantics { heading() }.padding(vertical = 8.dp),
                style = TypeScale.titleLarge
            )
        }
        val body = Modifier.fillMaxWidth().weight(1f)
        Column(
            if (scrolling) body.verticalScroll(scrollState).padding(horizontal = PageMargin, vertical = 8.dp) else body,
            verticalArrangement = Arrangement.spacedBy(4.dp),
            content = content
        )
    }
}

/** The heading of a section of a page (`Display`, `Map`, ...): a heading to the screen reader. */
@Composable
fun SectionHeading(text: String, modifier: Modifier = Modifier) {
    Text(
        text,
        modifier.fillMaxWidth().semantics { heading() }.padding(top = 16.dp, bottom = 4.dp),
        style = TypeScale.titleMedium
    )
}

/**
 * An entry of a page (STEPS 10.1): one element whose visible text is its [label] and, under it in
 * Slate, its [value]; it opens something when [onClick] is given, and shows [trailing] at its end
 * (a chevron to a page). At least 48 dp high, growing with its text (LOOK-5). The [modifier]
 * carries the entry's test id.
 */
@Composable
fun ListRow(label: String, value: String?, modifier: Modifier = Modifier, onClick: (() -> Unit)? = null, trailing: Symbol? = null) {
    val click = if (onClick != null) Modifier.clickable(role = Role.Button, onClick = onClick) else Modifier
    Row(
        modifier.fillMaxWidth().heightIn(min = MinTouch).then(click).padding(vertical = 4.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(16.dp)
    ) {
        Column(Modifier.weight(1f)) {
            Text(label, style = TypeScale.bodyLarge)
            if (value != null) Text(value, style = TypeScale.bodySmall, color = Palette.Slate)
        }
        if (trailing != null) SymbolIcon(trailing)
    }
}

/** A line between groups of a page. */
@Composable
fun Separator(modifier: Modifier = Modifier) {
    HorizontalDivider(modifier.padding(vertical = 4.dp), color = Palette.Line)
}
